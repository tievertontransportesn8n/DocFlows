export const dynamic = 'force-dynamic'

import { after, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { notifyTicket } from '@/lib/ticket-mail'
import { formatNote, type NoteMode } from '@/lib/note-format'
import { findTicket, getTicketUser } from '@/lib/ticket-service'
import { CLOSED_STATUS, LIMITS, statusInfo, TICKET_STATUSES, WAITING_STAFF } from '@/lib/tickets'

/** Situação depois da resposta do colaborador: volta para a fila se estava parada ou resolvida. */
const afterRequesterReply = (status: string) =>
  [CLOSED_STATUS, 'RESPONDIDO', 'EM_ESPERA'].includes(status) ? 'AGUARDANDO_ATENDIMENTO' : status

/** Responde o chamado ou registra uma nota interna (só a equipe). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getTicketUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos chamados.' }, { status: 403 })
  const ticket = await findTicket(user, (await params).id)
  if (!ticket) return NextResponse.json({ error: 'Chamado não encontrado.' }, { status: 404 })

  const payload = await req.json().catch(() => null)
  const body = typeof payload?.body === 'string' ? payload.body.trim() : ''
  if (!body) return NextResponse.json({ error: 'Escreva a mensagem.' }, { status: 400 })
  if (body.length > (payload.note ? LIMITS.note : LIMITS.message)) return NextResponse.json({ error: 'A mensagem é muito longa.' }, { status: 400 })
  if (payload.note && !user.isStaff) return NextResponse.json({ error: 'Somente a equipe registra notas.' }, { status: 403 })
  if (payload.status !== undefined && (!user.isStaff || !TICKET_STATUSES.some((s) => s.value === payload.status))) {
    return NextResponse.json({ error: 'Situação inválida.' }, { status: 400 })
  }

  const now = new Date()
  const author = { ticketId: ticket.id, authorId: user.id, authorName: user.name, fromStaff: user.isStaff }

  // Nota: raciocínio interno da equipe. Nunca gera e-mail nem aviso para o solicitante.
  if (payload.note) {
    const mode: NoteMode = ['text', 'sql', 'code'].includes(payload.format) ? payload.format : 'auto'
    const note = await formatNote(payload.body, mode)
    const [message] = await prisma.$transaction([
      prisma.ticketMessage.create({ data: { ...author, kind: 'NOTE', body: note } }),
      prisma.ticket.update({ where: { id: ticket.id }, data: { localChangedAt: now } }),
    ])
    await audit(user.id, 'NOTE_TICKET', 'ticket', ticket.id, { name: `#${ticket.id} ${ticket.title}` })
    return NextResponse.json({ id: message.id }, { status: 201 })
  }

  const status: string = user.isStaff
    ? payload.status ?? (WAITING_STAFF.includes(ticket.status) ? 'RESPONDIDO' : ticket.status)
    : afterRequesterReply(ticket.status)
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.ticketMessage.create({ data: { ...author, kind: 'REPLY', body } })
    await tx.ticket.update({
      where: { id: ticket.id },
      data: {
        status,
        closedAt: status === CLOSED_STATUS ? ticket.closedAt ?? now : null,
        lastActivityAt: now,
        localChangedAt: now,
        ...(user.isStaff ? { requesterUnread: true } : { staffUnread: true }),
      },
    })
    if (status !== ticket.status) {
      const text = `Situação: ${statusInfo(ticket.status).label} → ${statusInfo(status).label}`
      await tx.ticketMessage.create({ data: { ...author, kind: 'EVENT', body: text, createdAt: new Date(now.getTime() + 1000) } })
    }
    return created
  })
  await audit(user.id, 'REPLY_TICKET', 'ticket', ticket.id, { name: `#${ticket.id} ${ticket.title}` })
  after(() => (user.isStaff
    ? notifyTicket(ticket.id, 'reply', `${body}${status !== ticket.status ? `\n\nSituação do chamado: ${statusInfo(status).label}` : ''}`, message.id)
    : notifyTicket(ticket.id, 'team-reply', body)))
  return NextResponse.json({ id: message.id }, { status: 201 })
}
