import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { registeredEmail } from '@/lib/company-email'
import { getSessionUser } from '@/lib/permissions'
import { canUseModule } from '@/lib/modules'

export type TicketUser = { id: number; name: string; isStaff: boolean; sectorName: string | null }

/** Usuário com acesso aos chamados. Administradores formam a equipe de atendimento. */
export async function getTicketUser(): Promise<TicketUser | null> {
  const u = await getSessionUser()
  if (!u || !canUseModule(u, 'CHAMADOS')) return null
  return { id: Number(u.id), name: u.name ?? '', isStaff: u.role === 'ADMIN', sectorName: u.sectorName }
}

/** Regra central: a equipe vê tudo; o colaborador, só os chamados dele. */
export const visibleTickets = (user: TicketUser): Prisma.TicketWhereInput =>
  user.isStaff ? {} : { requesterId: user.id }

/** Início do registro de mudança de prioridade no histórico. */
export const PRIORITY_EVENT = 'Prioridade: '

/** Notas internas e mudanças de prioridade nunca saem para o colaborador. */
export const visibleMessages = (user: TicketUser): Prisma.TicketMessageWhereInput =>
  user.isStaff ? {} : { kind: { not: 'NOTE' }, NOT: { kind: 'EVENT', body: { startsWith: PRIORITY_EVENT } } }

export const parseId = (raw: unknown): number | null => {
  const id = Number(raw)
  return Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? id : null
}

/** Busca o chamado já aplicando a regra de visibilidade. */
export async function findTicket(user: TicketUser, rawId: string) {
  const id = parseId(rawId)
  return id ? prisma.ticket.findFirst({ where: { AND: [{ id }, visibleTickets(user)] } }) : null
}

/** Dados do cadastro que preenchem um chamado novo. */
export async function getContact(userId: number) {
  const row = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, anydesk: true } })
  return { email: registeredEmail(row?.email), anydesk: row?.anydesk ?? null }
}

/** Pessoas que podem ser responsáveis por um chamado. */
export const listStaff = () =>
  prisma.user.findMany({
    where: { isActive: true, role: { name: 'ADMIN' } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  })

/** Nome de categoria ou assunto, sem espaços sobrando. */
export const cleanOptionName = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
