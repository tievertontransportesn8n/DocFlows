export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import type { TicketAlertsResponse } from '@/lib/ticket-alerts'
import { getTicketUser, visibleTickets } from '@/lib/ticket-service'

/** Avisos de chamados de quem está logado: não lidos e os últimos lidos. */
export async function GET() {
  const user = await getTicketUser()
  if (!user) return NextResponse.json({ pending: [], recent: [] } satisfies TicketAlertsResponse)

  // Quem deixou de ver o chamado (ex.: saiu da equipe) deixa de ver o aviso dele.
  const where = { userId: user.id, ticket: visibleTickets(user) }
  const include = { ticket: { select: { title: true } } } as const
  const [pending, recent] = await Promise.all([
    prisma.ticketAlert.findMany({ where: { ...where, readAt: null }, include, orderBy: { id: 'desc' }, take: 50 }),
    prisma.ticketAlert.findMany({ where: { ...where, readAt: { not: null } }, include, orderBy: { readAt: 'desc' }, take: 5 }),
  ])
  const toAlert = (a: (typeof pending)[number]) => ({
    id: a.id, source: 'ticket' as const, href: `/chamados/${a.ticketId}`, ticketId: a.ticketId, title: a.title, ticketTitle: a.ticket.title,
    createdAt: a.createdAt.toISOString(), readAt: a.readAt?.toISOString() ?? null,
  })
  return NextResponse.json({ pending: pending.map(toAlert), recent: recent.map(toAlert) } satisfies TicketAlertsResponse)
}
