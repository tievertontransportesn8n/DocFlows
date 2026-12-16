export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getTicketUser } from '@/lib/ticket-service'
import { WAITING_STAFF } from '@/lib/tickets'

/** Número do menu: chamados aguardando a equipe ou com novidade para o colaborador. */
export async function GET() {
  const user = await getTicketUser()
  if (!user) return NextResponse.json({ pending: 0 })
  const pending = await prisma.ticket.count({
    where: user.isStaff ? { status: { in: WAITING_STAFF } } : { requesterId: user.id, requesterUnread: true },
  })
  return NextResponse.json({ pending })
}
