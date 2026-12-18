export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { describe, notifyAgents } from '@/lib/payment-alerts'
import { cleanLine, cleanText, getPaymentUser, parseId, readUpload, visiblePayments } from '@/lib/payment-service'
import { MAX_FILE_MB } from '@/lib/tickets'
import {
  detectPixKey, isFullName, parseAmount, PAYMENT_LIMITS, PAYMENT_MAX_FILES, PAYMENT_METHODS, PAYMENT_STATUSES, START_STATUS,
} from '@/lib/payments'

/** Linhas por página aceitas; 'todas' traz a lista inteira, sem paginar. */
const PAGE_SIZES = [5, 10, 25, 50] as const
/**
 * Colunas ordenáveis. Os códigos de situação e de forma em ordem alfabética coincidem
 * com os rótulos (Agendado, Aguardando informações, Cancelado… / Boleto, PIX).
 */
const SORTS = { createdAt: 'createdAt', status: 'status', method: 'method' } as const
const DEFAULT_PAGE_SIZE = 5
const denied = () => NextResponse.json({ error: 'Sem acesso aos pagamentos.' }, { status: 403 })
const OPEN = PAYMENT_STATUSES.filter((s) => !s.final).map((s) => s.value)

function statusFilter(value: string | null): Prisma.PaymentRequestWhereInput {
  if (value === 'todos') return {}
  if (value === 'finalizados') return { status: { notIn: OPEN } }
  if (PAYMENT_STATUSES.some((s) => s.value === value)) return { status: value! }
  return { status: { in: OPEN } }
}

/** Lista os pedidos visíveis, com filtros e a contagem por situação. */
export async function GET(req: Request) {
  const user = await getPaymentUser()
  if (!user) return denied()

  const params = new URL(req.url).searchParams
  const scope = visiblePayments(user)
  const filters: Prisma.PaymentRequestWhereInput[] = [scope, statusFilter(params.get('status'))]
  const method = params.get('method')
  if (PAYMENT_METHODS.some((m) => m.value === method)) filters.push({ method: method! })

  const q = params.get('q')?.trim().slice(0, 100)
  if (q) {
    const number = parseId(q.replace(/^#/, ''))
    const contains = { contains: q, mode: 'insensitive' as const }
    filters.push({
      OR: [{ payee: contains }, { notes: contains }, { requesterName: contains }, { authorizedBy: contains }, { pixKey: contains }, ...(number ? [{ id: number }] : [])],
    })
  }

  const where = { AND: filters }
  const all = params.get('size') === 'todas'
  const size = PAGE_SIZES.find((n) => String(n) === params.get('size')) ?? DEFAULT_PAGE_SIZE
  const page = all ? 1 : parseId(params.get('page')) ?? 1
  const sort = SORTS[params.get('sort') as keyof typeof SORTS] ?? 'createdAt'
  const dir = params.get('dir') === 'asc' ? 'asc' : 'desc'
  // Empate (mesma situação ou forma): o mais recente primeiro.
  const orderBy: Prisma.PaymentRequestOrderByWithRelationInput[] = sort === 'createdAt'
    ? [{ createdAt: dir }, { id: dir }]
    : [{ [sort]: dir }, { createdAt: 'desc' }, { id: 'desc' }]
  const [items, total, byStatus] = await Promise.all([
    prisma.paymentRequest.findMany({
      where,
      orderBy,
      ...(all ? {} : { skip: (page - 1) * size, take: size }),
      select: {
        // O favorecido fica fora da lista: só aparece ao abrir o pedido.
        id: true, method: true, amount: true, status: true, hasInvoice: true, requesterName: true,
        sectorName: true, authorizedBy: true, createdAt: true, updatedAt: true,
      },
    }),
    prisma.paymentRequest.count({ where }),
    prisma.paymentRequest.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
  ])

  return NextResponse.json({
    isAgent: user.isAgent,
    items: items.map((p) => ({ ...p, amount: Number(p.amount) })),
    total,
    pages: all ? 1 : Math.max(1, Math.ceil(total / size)),
    byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])),
  })
}

/** Abre um pedido de pagamento. Recebe um formulário com os campos e os arquivos. */
export async function POST(req: Request) {
  const user = await getPaymentUser()
  if (!user) return denied()
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

  const length = Number(req.headers.get('content-length'))
  if (!length || length > PAYMENT_MAX_FILES * MAX_FILE_MB * 1024 * 1024 + 256 * 1024) return fail('Os arquivos enviados são grandes demais.', 413)
  const form = await req.formData().catch(() => null)
  if (!form) return fail('Formulário inválido.')

  const method = String(form.get('method') ?? '')
  if (!PAYMENT_METHODS.some((m) => m.value === method)) return fail('Escolha PIX ou boleto.')

  const amount = parseAmount(form.get('amount'))
  if (amount === null || amount <= 0 || amount > PAYMENT_LIMITS.maxAmount) return fail('Informe um valor válido.')

  const notes = cleanText(form.get('notes'), PAYMENT_LIMITS.notes)
  if (notes.length < 5) return fail('Conte para onde vai o pagamento e para que será usado.')
  if (notes.length > PAYMENT_LIMITS.notes) return fail(`A observação pode ter até ${PAYMENT_LIMITS.notes} caracteres.`)

  const invoice = String(form.get('hasInvoice') ?? '')
  if (invoice !== 'sim' && invoice !== 'nao') return fail('Informe se o pagamento tem nota fiscal.')

  const authorizedBy = cleanLine(form.get('authorizedBy'), PAYMENT_LIMITS.authorizedBy)
  if (!isFullName(authorizedBy) || authorizedBy.length > PAYMENT_LIMITS.authorizedBy) return fail('Informe o nome completo de quem autorizou o pagamento.')

  const payee = cleanLine(form.get('payee'), PAYMENT_LIMITS.payee)
  if (payee.length < 3) return fail('Informe o favorecido: o nome de quem vai receber.')
  if (payee.length > PAYMENT_LIMITS.payee) return fail(`O favorecido pode ter até ${PAYMENT_LIMITS.payee} caracteres.`)

  // O tipo da chave é identificado aqui, pelo que foi digitado; o navegador não escolhe.
  let pixKeyType: string | null = null
  let pixKey: string | null = null
  if (method === 'PIX') {
    const detected = detectPixKey(String(form.get('pixKey') ?? ''))
    if ('error' in detected) return fail(detected.error)
    pixKeyType = detected.type
    pixKey = detected.key
  }

  // Arquivos: o boleto é obrigatório no boleto; a nota pode ir junto em qualquer forma.
  const uploads: { kind: string; file: FormDataEntryValue }[] = [
    ...(method === 'BOLETO' ? form.getAll('boleto').map((file) => ({ kind: 'BOLETO', file })) : []),
    ...form.getAll('nota').map((file) => ({ kind: 'NOTA', file })),
  ]
  if (method === 'BOLETO' && !uploads.some((u) => u.kind === 'BOLETO')) return fail('Anexe o boleto.')
  if (uploads.length > PAYMENT_MAX_FILES) return fail(`São até ${PAYMENT_MAX_FILES} arquivos por pedido.`)
  const files = []
  for (const u of uploads) {
    const read = await readUpload(u.file)
    if ('error' in read) return fail(read.error)
    files.push({ ...read, kind: u.kind, uploadedById: user.id, uploadedByName: user.name })
  }

  const recent = await prisma.paymentRequest.count({ where: { requesterId: user.id, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } } })
  if (recent >= 20) return fail('Você abriu muitos pedidos em pouco tempo. Aguarde alguns minutos.', 429)

  const payment = await prisma.paymentRequest.create({
    data: {
      method, pixKeyType, pixKey, payee, amount: new Prisma.Decimal(amount.toFixed(2)), notes,
      hasInvoice: invoice === 'sim', authorizedBy, status: START_STATUS,
      requesterId: user.id, requesterName: user.name, sectorName: user.sectorName,
      events: { create: { kind: 'CREATED', status: START_STATUS, authorId: user.id, authorName: user.name, fromAgent: false } },
      attachments: { create: files },
    },
    select: { id: true, requesterId: true, method: true, payee: true, amount: true },
  })
  await notifyAgents(payment, user, `Novo pedido de pagamento #${payment.id} de ${user.name}`, {
    heading: `Novo pedido de pagamento #${payment.id} de ${user.name}`,
    body: [describe(payment), `Observação: ${notes}`, `Nota fiscal: ${invoice === 'sim' ? 'tem nota' : 'não tem nota'}`, `Autorizado por: ${authorizedBy}`].join('\n'),
  })
  await audit(user.id, 'CREATE_PAYMENT', 'payment', payment.id, { name: `#${payment.id} ${method} ${payee || ''}`.trim() })
  return NextResponse.json({ id: payment.id }, { status: 201 })
}
