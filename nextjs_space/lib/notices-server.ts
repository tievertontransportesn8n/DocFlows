import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { ONLINE_WINDOW_MS } from '@/lib/notices'

export type Sender = {
  id: number
  name: string
  isAdmin: boolean
  canSend: boolean
  sectorId: number | null
}

/**
 * Quem está logado e o que pode fazer na Central de Avisos. Os dados vêm do
 * banco a cada chamada: mudar o nível no organograma vale na hora.
 * Podem enviar: administradores, gestores e coordenadores.
 */
export async function getNoticeUser(): Promise<Sender | null> {
  const session = await auth()
  const id = Number((session?.user as any)?.id)
  if (!Number.isSafeInteger(id)) return null
  const u = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, isActive: true, sectorId: true, orgLevel: true, role: { select: { name: true } } },
  })
  if (!u?.isActive) return null
  const isAdmin = u.role.name === 'ADMIN'
  const manager = u.orgLevel === 'GESTOR' || u.orgLevel === 'COORDENADOR'
  return { id: u.id, name: u.name, isAdmin, canSend: isAdmin || (manager && u.sectorId !== null), sectorId: u.sectorId }
}

/** Aviso em vigor: não encerrado e dentro do prazo de exibição. */
export const activeNotice = (now = new Date()) => ({
  closedAt: null,
  OR: [{ endsAt: null }, { endsAt: { gt: now } }],
})

/** Ids dos usuários com sessão aberta e sinal de presença recente. */
export async function onlineUserIds(): Promise<Set<number>> {
  const since = new Date(Date.now() - ONLINE_WINDOW_MS)
  const rows = await prisma.userSession.findMany({
    where: { endedAt: null, lastSeenAt: { gte: since } },
    select: { userId: true },
    distinct: ['userId'],
  })
  return new Set(rows.map((r) => r.userId))
}

/** Usuários que o remetente pode escolher: ativos e não administradores (admin: todos os setores; demais: só o próprio). */
export async function selectableUsers(sender: Sender) {
  return prisma.user.findMany({
    where: {
      isActive: true,
      id: { not: sender.id },
      role: { name: { not: 'ADMIN' } },
      ...(sender.isAdmin ? {} : { sectorId: sender.sectorId }),
    },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, sector: { select: { name: true } } },
  })
}
