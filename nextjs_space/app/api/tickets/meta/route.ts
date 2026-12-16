export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getContact, getTicketUser, listStaff } from '@/lib/ticket-service'
import { TICKET_SECTORS } from '@/lib/tickets'

/** Opções dos formulários e os dados já conhecidos de quem está logado. */
export async function GET() {
  const user = await getTicketUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos chamados.' }, { status: 403 })

  const [categories, sectors, last, staff, names, contact] = await Promise.all([
    prisma.ticketCategory.findMany({
      where: { isActive: true, ...(user.isStaff ? {} : { internal: false }) },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, subjects: { where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } } },
    }),
    prisma.sector.findMany({ select: { name: true } }),
    prisma.ticket.findFirst({
      where: { requesterId: user.id, legacyId: null },
      orderBy: { id: 'desc' },
      select: { contactEmail: true, sectorName: true },
    }),
    user.isStaff ? listStaff() : [],
    user.isStaff
      ? prisma.ticket.findMany({ where: { assigneeName: { not: null } }, distinct: ['assigneeName'], select: { assigneeName: true } })
      : [],
    getContact(user.id),
  ])
  const unique = (list: string[]) => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  return NextResponse.json({
    isStaff: user.isStaff,
    name: user.name,
    // Do cadastro: a conversa não pergunta de novo.
    email: contact.email,
    anydesk: contact.anydesk,
    sector: user.sectorName,
    // Do último chamado: apenas sugestões para quem não tem o dado no cadastro.
    lastEmail: last?.contactEmail ?? null,
    lastSector: last?.sectorName ?? null,
    sectors: unique([...TICKET_SECTORS, ...sectors.map((s) => s.name)]),
    categories,
    staff,
    assigneeNames: unique(names.map((n) => n.assigneeName!)),
  })
}
