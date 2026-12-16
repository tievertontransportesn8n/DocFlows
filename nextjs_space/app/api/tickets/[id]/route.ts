export const dynamic = 'force-dynamic'

import { after, NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { audit, listChanges } from '@/lib/audit'
import { notifyTicket } from '@/lib/ticket-mail'
import { findTicket, getTicketUser, listStaff, parseId, PRIORITY_EVENT, visibleMessages } from '@/lib/ticket-service'
import { CLOSED_STATUS, isEmail, priorityInfo, statusInfo, TICKET_PRIORITIES, TICKET_STATUSES } from '@/lib/tickets'

type Ctx = { params: Promise<{ id: string }> }
const denied = () => NextResponse.json({ error: 'Sem acesso aos chamados.' }, { status: 403 })
const notFound = () => NextResponse.json({ error: 'Chamado não encontrado.' }, { status: 404 })
const fileFields = { id: true, name: true, size: true, mimeType: true } as const

export async function GET(_req: Request, { params }: Ctx) {
  const user = await getTicketUser()
  if (!user) return denied()
  const ticket = await findTicket(user, (await params).id)
  if (!ticket) return notFound()

  const [messages, attachments, category, subject] = await Promise.all([
    prisma.ticketMessage.findMany({
      where: { AND: [{ ticketId: ticket.id }, visibleMessages(user)] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true, kind: true, authorName: true, fromStaff: true, body: true, legacyFiles: true, createdAt: true,
        emailStatus: user.isStaff, attachments: { select: fileFields, orderBy: { id: 'asc' } },
      },
    }),
    prisma.ticketAttachment.findMany({ where: { ticketId: ticket.id, messageId: null }, select: fileFields, orderBy: { id: 'asc' } }),
    ticket.categoryId ? prisma.ticketCategory.findUnique({ where: { id: ticket.categoryId }, select: { id: true, name: true } }) : null,
    ticket.subjectId ? prisma.ticketSubject.findUnique({ where: { id: ticket.subjectId }, select: { id: true, name: true } }) : null,
  ])

  const isRequester = ticket.requesterId === user.id
  const read = {
    ...(isRequester && ticket.requesterUnread ? { requesterUnread: false } : {}),
    ...(user.isStaff && ticket.staffUnread ? { staffUnread: false } : {}),
  }
  if (Object.keys(read).length) await prisma.ticket.update({ where: { id: ticket.id }, data: read })

  return NextResponse.json({
    id: ticket.id, legacyCode: ticket.legacyCode, title: ticket.title, description: ticket.description, summary: ticket.summary,
    status: ticket.status, ...(user.isStaff ? { priority: ticket.priority } : {}), category, subject, sectorName: ticket.sectorName,
    requesterName: ticket.requesterName, contactEmail: ticket.contactEmail, anydesk: ticket.anydesk,
    assigneeId: ticket.assigneeId, assigneeName: ticket.assigneeName, legacyFiles: ticket.legacyFiles,
    createdAt: ticket.createdAt, closedAt: ticket.closedAt, lastActivityAt: ticket.lastActivityAt,
    linked: ticket.requesterId !== null, isStaff: user.isStaff, messages, attachments,
  })
}

/** Equipe: situação, prioridade, categoria e responsável. Colaborador: e-mail e encerrar o próprio chamado. */
export async function PATCH(req: Request, { params }: Ctx) {
  const user = await getTicketUser()
  if (!user) return denied()
  const ticket = await findTicket(user, (await params).id)
  if (!ticket) return notFound()
  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

  if (!user.isStaff) {
    const allowed = Object.keys(body).every((k) => k === 'contactEmail' || (k === 'status' && body.status === CLOSED_STATUS))
    if (!allowed) return fail('Somente a equipe pode fazer esta alteração.', 403)
  }

  const now = new Date()
  const data: Prisma.TicketUncheckedUpdateInput = {}
  const events: string[] = []
  let statusEvent: string | null = null

  if (body.contactEmail !== undefined) {
    const email = String(body.contactEmail).trim().toLowerCase()
    if (!isEmail(email)) return fail('Informe um e-mail válido.')
    data.contactEmail = email
  }
  if (body.status !== undefined && body.status !== ticket.status) {
    if (!TICKET_STATUSES.some((s) => s.value === body.status)) return fail('Situação inválida.')
    data.status = body.status
    data.closedAt = body.status === CLOSED_STATUS ? now : null
    if (user.isStaff) data.requesterUnread = true
    else data.staffUnread = true
    statusEvent = `Situação: ${statusInfo(ticket.status).label} → ${statusInfo(body.status).label}`
  }
  if (body.priority !== undefined && body.priority !== ticket.priority) {
    if (!TICKET_PRIORITIES.some((p) => p.value === body.priority)) return fail('Prioridade inválida.')
    data.priority = body.priority
    events.push(`${PRIORITY_EVENT}${priorityInfo(ticket.priority).label} → ${priorityInfo(body.priority).label}`)
  }
  if (body.categoryId !== undefined && (body.categoryId ?? null) !== ticket.categoryId) {
    const category = body.categoryId === null ? null : await prisma.ticketCategory.findUnique({ where: { id: parseId(body.categoryId) ?? 0 } })
    if (body.categoryId !== null && !category) return fail('Categoria inválida.')
    data.categoryId = category?.id ?? null
    // O assunto pertence à categoria: muda junto.
    data.subjectId = null
    events.push(`Categoria: ${category?.name ?? 'sem categoria'}`)
  }
  const current = data.categoryId === undefined
    ? { categoryId: ticket.categoryId, subjectId: ticket.subjectId }
    : { categoryId: data.categoryId as number | null, subjectId: null }
  if (body.subjectId !== undefined && (body.subjectId ?? null) !== current.subjectId) {
    const subject = body.subjectId === null || !current.categoryId ? null
      : await prisma.ticketSubject.findFirst({ where: { id: parseId(body.subjectId) ?? 0, categoryId: current.categoryId } })
    if (body.subjectId !== null && !subject) return fail('Assunto inválido.')
    data.subjectId = subject?.id ?? null
    events.push(`Assunto: ${subject?.name ?? 'sem assunto'}`)
  }
  if (body.assigneeId !== undefined) {
    const assignee = body.assigneeId === null ? null : (await listStaff()).find((s) => s.id === Number(body.assigneeId))
    if (assignee === undefined) return fail('Responsável inválido.')
    if ((assignee?.name ?? null) !== ticket.assigneeName || (assignee?.id ?? null) !== ticket.assigneeId) {
      data.assigneeId = assignee?.id ?? null
      data.assigneeName = assignee?.name ?? null
      events.push(assignee ? `Responsável: ${assignee.name}` : 'Responsável removido')
    }
  }
  // A prioridade é informação da equipe: não gera aviso nem e-mail para o solicitante.
  const shared = events.filter((e) => !e.startsWith(PRIORITY_EVENT))
  if (user.isStaff && shared.length) data.requesterUnread = true
  if (Object.keys(data).length === 0) return NextResponse.json({ ok: true })

  const event = (text: string) => prisma.ticketMessage.create({
    data: { ticketId: ticket.id, kind: 'EVENT', authorId: user.id, authorName: user.name, fromStaff: user.isStaff, body: text },
  })
  const [updated, ...created] = await prisma.$transaction([
    prisma.ticket.update({ where: { id: ticket.id }, data: { ...data, localChangedAt: now, lastActivityAt: now } }),
    ...[...(statusEvent ? [statusEvent] : []), ...events].map(event),
  ])

  await audit(user.id, 'UPDATE_TICKET', 'ticket', ticket.id, {
    name: `#${ticket.id} ${ticket.title}`,
    changes: listChanges([
      ['Situação', statusInfo(ticket.status).label, statusInfo(updated.status).label],
      ['Prioridade', priorityInfo(ticket.priority).label, priorityInfo(updated.priority).label],
      ['Responsável', ticket.assigneeName, updated.assigneeName],
      ['E-mail de aviso', ticket.contactEmail, updated.contactEmail],
    ]),
  })
  // Um único e-mail por alteração, mesmo que mude mais de um campo.
  if (statusEvent || shared.length) {
    const status = !statusEvent ? null
      : updated.status !== CLOSED_STATUS ? statusEvent
      : user.isStaff ? 'Seu chamado foi marcado como resolvido. Se o problema continuar, responda no chamado para reabri-lo.'
      : 'Você encerrou este chamado. Se o problema voltar, responda no chamado para reabri-lo.'
    const text = [status, ...shared].filter(Boolean).join('\n')
    after(() => notifyTicket(ticket.id, statusEvent ? 'status' : 'update', text, created.find((m) => !m.body.startsWith(PRIORITY_EVENT))?.id))
  }
  return NextResponse.json({ ok: true })
}
