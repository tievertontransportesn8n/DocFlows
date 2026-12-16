export const dynamic = 'force-dynamic'

import { after, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { audit, listChanges } from '@/lib/audit'
import { alertStaff } from '@/lib/ticket-alerts'
import { notifyTicket } from '@/lib/ticket-mail'
import { suggestTitle } from '@/lib/ticket-title'
import { getContact, getTicketUser, parseId, visibleTickets } from '@/lib/ticket-service'
import { CLOSED_STATUS, IMPACT_OPTIONS, impactPriority, isEmail, LIMITS, priorityInfo, summarize, TICKET_STATUSES, WAITING_STAFF } from '@/lib/tickets'

const PAGE_SIZE = 25
const denied = () => NextResponse.json({ error: 'Sem acesso aos chamados.' }, { status: 403 })

function statusFilter(value: string | null): Prisma.TicketWhereInput {
  if (value === 'todos') return {}
  if (value === 'resolvidos') return { status: CLOSED_STATUS }
  if (value === 'aguardando') return { status: { in: WAITING_STAFF } }
  if (TICKET_STATUSES.some((s) => s.value === value)) return { status: value! }
  return { status: { not: CLOSED_STATUS } }
}

/** Lista os chamados visíveis, com filtros e o resumo por situação. */
export async function GET(req: Request) {
  const user = await getTicketUser()
  if (!user) return denied()

  const params = new URL(req.url).searchParams
  const scope = visibleTickets(user)
  const filters: Prisma.TicketWhereInput[] = [scope, statusFilter(params.get('status'))]

  const q = params.get('q')?.trim().slice(0, 100)
  if (q) {
    const number = parseId(q.replace(/^#/, ''))
    const contains = { contains: q, mode: 'insensitive' as const }
    filters.push({
      OR: [{ title: contains }, { description: contains }, { requesterName: contains }, { legacyCode: contains }, ...(number ? [{ id: number }] : [])],
    })
  }
  if (user.isStaff) {
    const category = parseId(params.get('category'))
    const priority = params.get('priority')
    const assignee = params.get('assignee')
    if (category) filters.push({ categoryId: category })
    if (priority) filters.push({ priority })
    if (assignee === '@me') filters.push({ assigneeId: user.id })
    else if (assignee === '@none') filters.push({ assigneeName: null })
    else if (assignee) filters.push({ assigneeName: assignee })
  }

  const where = { AND: filters }
  const page = parseId(params.get('page')) ?? 1
  const [items, total, byStatus, unassigned] = await Promise.all([
    prisma.ticket.findMany({
      where,
      orderBy: [{ lastActivityAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true, legacyCode: true, title: true, status: true, priority: true, sectorName: true, requesterName: true,
        assigneeName: true, requesterUnread: true, staffUnread: true, createdAt: true, lastActivityAt: true,
        category: { select: { name: true } }, subject: { select: { name: true } },
      },
    }),
    prisma.ticket.count({ where }),
    prisma.ticket.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    user.isStaff ? prisma.ticket.count({ where: { assigneeName: null, status: { not: CLOSED_STATUS } } }) : 0,
  ])

  const countOf = (match: (status: string) => boolean) =>
    byStatus.filter((s) => match(s.status)).reduce((sum, s) => sum + s._count._all, 0)
  return NextResponse.json({
    items: items.map(({ staffUnread, requesterUnread, priority, ...t }) => ({ ...t, ...(user.isStaff ? { priority } : {}), unread: user.isStaff ? staffUnread : requesterUnread })),
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    summary: {
      open: countOf((s) => s !== CLOSED_STATUS),
      waiting: countOf((s) => WAITING_STAFF.includes(s)),
      resolved: countOf((s) => s === CLOSED_STATUS),
      unassigned,
    },
  })
}

/** Abre um chamado a partir das respostas da conversa. */
export async function POST(req: Request) {
  const user = await getTicketUser()
  if (!user) return denied()
  const body = await req.json().catch(() => null)
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  // Setor e e-mail do cadastro prevalecem; as respostas só valem para quem ainda não os tem.
  const sector = (user.sectorName ?? text(body?.sector)).replace(/\s+/g, ' ')
  const contact = await getContact(user.id)
  const email = contact.email ?? text(body?.email).toLowerCase()
  const problem = text(body?.problem)
  const anydesk = text(body?.anydesk)
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

  if (!sector || sector.length > LIMITS.sector) return fail('Informe o setor.')
  if (!isEmail(email)) return fail('Informe um e-mail válido.')
  if (problem.length < 10 || problem.length > LIMITS.description) return fail('Conte um pouco mais sobre o que aconteceu.')
  if (!IMPACT_OPTIONS.some((o) => o.label === body.impact)) return fail('Informe o impacto.')
  if (anydesk.length > LIMITS.anydesk) return fail('O Anydesk informado é muito longo.')

  // Vazio quando o assunto foi gerado do relato; a pessoa pode ter escrito ou corrigido o dela.
  const title = text(body.title).replace(/\s+/g, ' ') || suggestTitle(problem) || ''
  if (title.length < 3 || title.length > LIMITS.title) return fail(`O assunto deve ter de 3 a ${LIMITS.title} caracteres.`)

  let categoryId: number | null = null
  if (body.categoryId) {
    const category = await prisma.ticketCategory.findFirst({
      where: { id: parseId(body.categoryId) ?? 0, isActive: true, ...(user.isStaff ? {} : { internal: false }) },
    })
    if (!category) return fail('Categoria inválida.')
    categoryId = category.id
  }
  let subjectId: number | null = null
  if (body.subjectId) {
    const subject = categoryId && await prisma.ticketSubject.findFirst({ where: { id: parseId(body.subjectId) ?? 0, categoryId, isActive: true } })
    if (!subject) return fail('Assunto inválido.')
    subjectId = subject.id
  }

  const recent = await prisma.ticket.count({ where: { requesterId: user.id, createdAt: { gt: new Date(Date.now() - 10 * 60_000) } } })
  if (recent >= 10) return fail('Você abriu muitos chamados em pouco tempo. Aguarde alguns minutos.', 429)

  const ticket = await prisma.ticket.create({
    data: {
      title, description: problem, summary: summarize(problem), categoryId, subjectId, sectorName: sector, contactEmail: email, anydesk: anydesk || null,
      priority: impactPriority(body.impact), requesterId: user.id, requesterName: user.name, staffUnread: true,
    },
    select: { id: true, title: true },
  })
  // O Anydesk informado vale para os próximos chamados. Campo vazio não apaga o cadastro.
  if (anydesk && anydesk !== contact.anydesk) {
    await prisma.user.update({ where: { id: user.id }, data: { anydesk } })
    await audit(user.id, 'UPDATE_OWN_ANYDESK', 'user', user.id, { name: user.name, changes: listChanges([['Anydesk', contact.anydesk, anydesk]]) })
  }
  await audit(user.id, 'CREATE_TICKET', 'ticket', ticket.id, { name: `#${ticket.id} ${ticket.title}` })
  await alertStaff(ticket.id, user)
  after(async () => {
    await notifyTicket(ticket.id, 'created', `${title}\n\n${problem}`)
    await notifyTicket(ticket.id, 'team-created', `${title}\n\n${problem}\n\nPrioridade: ${priorityInfo(impactPriority(body.impact)).label}`)
  })
  return NextResponse.json({ id: ticket.id }, { status: 201 })
}
