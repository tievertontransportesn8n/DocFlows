import { prisma } from '@/lib/db'
import { listStaff } from '@/lib/ticket-service'

/** Aviso de chamado mostrado no sininho, junto da Central de avisos. */
export type TicketAlert = {
  id: number
  /** De onde vem o aviso: chamado ou pedido de pagamento. */
  source: 'ticket' | 'payment'
  /** Página que o aviso abre. */
  href: string
  ticketId: number
  title: string
  ticketTitle: string
  createdAt: string
  readAt: string | null
}
export type TicketAlertsResponse = { pending: TicketAlert[]; recent: TicketAlert[] }

/** Um aviso não lido por pessoa e chamado: o novo substitui o anterior e volta a tocar. */
async function createAlerts(ticketId: number, userIds: number[], title: string) {
  if (!userIds.length) return
  try {
    await prisma.$transaction([
      prisma.ticketAlert.deleteMany({ where: { ticketId, userId: { in: userIds }, readAt: null } }),
      prisma.ticketAlert.createMany({ data: userIds.map((userId) => ({ ticketId, userId, title })) }),
    ])
  } catch (e: any) {
    // O aviso nunca desfaz nem interrompe a operação no chamado.
    console.error('TICKET_ALERT', ticketId, e?.message)
  }
}

/** Chamado aberto: avisa os administradores, menos quem abriu. */
export async function alertStaff(ticketId: number, openedBy: { id: number; name: string }) {
  const staff = await listStaff().catch(() => [])
  await createAlerts(ticketId, staff.filter((s) => s.id !== openedBy.id).map((s) => s.id), `Novo chamado #${ticketId} de ${openedBy.name}`)
}

/** Retorno da equipe: avisa o dono do chamado, menos quando foi ele mesmo que fez a alteração. */
export async function alertRequester(ticket: { id: number; requesterId: number | null }, actorId: number, title: string) {
  if (ticket.requesterId && ticket.requesterId !== actorId) await createAlerts(ticket.id, [ticket.requesterId], title)
}
