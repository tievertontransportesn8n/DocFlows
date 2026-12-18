export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { findPayment, getPaymentUser, readUpload } from '@/lib/payment-service'
import { notifyAgents, notifyRequester } from '@/lib/payment-alerts'
import { attachmentKindLabel, isFinal } from '@/lib/payments'
import { MAX_FILE_MB } from '@/lib/tickets'

const MAX_PER_PAYMENT = 30

/** Anexa um arquivo depois da abertura. O solicitante envia nota ou outro; a equipe, também o comprovante. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getPaymentUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos pagamentos.' }, { status: 403 })
  const payment = await findPayment(user, (await params).id)
  if (!payment) return NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

  const length = Number(req.headers.get('content-length'))
  if (!length || length > MAX_FILE_MB * 1024 * 1024 + 64 * 1024) return fail(`Cada arquivo pode ter até ${MAX_FILE_MB} MB.`, 413)
  const form = await req.formData().catch(() => null)
  const kind = String(form?.get('kind') ?? '')
  // Comprovante: só o atendente envia. Nota e outros: só quem abriu o pedido, enquanto está aberto.
  const isRequester = payment.requesterId === user.id
  if (kind === 'COMPROVANTE') {
    if (!user.isAgent) return fail('Só o atendente de pagamentos envia o comprovante.', 403)
  } else if (kind === 'NOTA' || kind === 'OUTRO') {
    if (!isRequester) return fail('Só quem abriu o pedido anexa nota ou outros arquivos.', 403)
    if (isFinal(payment.status)) return fail('Este pedido foi finalizado e não recebe novos arquivos.', 409)
  } else return fail('Tipo de arquivo inválido.')
  if (await prisma.paymentAttachment.count({ where: { paymentId: payment.id } }) >= MAX_PER_PAYMENT) return fail('Este pedido já tem arquivos demais.')

  const read = await readUpload(form?.get('file'))
  if ('error' in read) return fail(read.error)
  const saved = await prisma.paymentAttachment.create({
    data: { ...read, paymentId: payment.id, kind, uploadedById: user.id, uploadedByName: user.name },
    select: { id: true, kind: true, name: true, size: true, mimeType: true, uploadedByName: true, createdAt: true },
  })
  await prisma.paymentRequest.update({ where: { id: payment.id }, data: { updatedAt: new Date() } })
  const what = `${attachmentKindLabel(kind)} anexado ao pagamento #${payment.id}`
  if (kind === 'COMPROVANTE') { if (!isRequester) await notifyRequester(payment, user, what) }
  else await notifyAgents(payment, user, `${what} por ${user.name}`)
  await audit(user.id, 'ATTACH_PAYMENT', 'payment', payment.id, { name: `#${payment.id} ${attachmentKindLabel(kind)}: ${saved.name}` })
  return NextResponse.json(saved, { status: 201 })
}
