export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { describe } from '@/lib/payment-alerts'
import { getPaymentUser, visiblePayments } from '@/lib/payment-service'
import type { TicketAlertsResponse } from '@/lib/ticket-alerts'

/** Avisos de pagamentos de quem está logado, no mesmo formato dos avisos de chamados. */
export async function GET() {
  const user = await getPaymentUser()
  if (!user) return NextResponse.json({ pending: [], recent: [] } satisfies TicketAlertsResponse)

  // Quem deixou de ver o pedido (ex.: saiu da equipe) deixa de ver o aviso dele.
  const where = { userId: user.id, payment: visiblePayments(user) }
  const include = { payment: { select: { id: true, requesterId: true, method: true, payee: true, amount: true } } } as const
  const [pending, recent] = await Promise.all([
    prisma.paymentAlert.findMany({ where: { ...where, readAt: null }, include, orderBy: { id: 'desc' }, take: 50 }),
    prisma.paymentAlert.findMany({ where: { ...where, readAt: { not: null } }, include, orderBy: { readAt: 'desc' }, take: 5 }),
  ])
  const toAlert = (a: (typeof pending)[number]) => ({
    id: a.id, source: 'payment' as const, href: `/pagamentos/${a.paymentId}`, ticketId: a.paymentId, title: a.title,
    ticketTitle: describe(a.payment), createdAt: a.createdAt.toISOString(), readAt: a.readAt?.toISOString() ?? null,
  })
  return NextResponse.json({ pending: pending.map(toAlert), recent: recent.map(toAlert) } satisfies TicketAlertsResponse)
}
