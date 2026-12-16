import { randomUUID } from 'crypto'
import { prisma } from '@/lib/db'
import { audit, requestInfo } from '@/lib/audit'
import { getLogSettings } from '@/lib/log-settings'

/**
 * Tempo de sessão. O navegador envia um sinal por minuto enquanto o sistema está
 * aberto; sem sinal pelo tempo configurado, a sessão termina no último sinal.
 * O cookie de login dura mais que isso: ao voltar, abre-se um novo período.
 */
const timeoutMs = async () => (await getLogSettings()).sessionTimeoutMinutes * 60_000

const seconds = (from: Date, to: Date) => Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000))

type Closed = { userId: number; startedAt: Date; lastSeenAt: Date; ipAddress: string | null }

const logTimeout = (s: Closed) =>
  audit(s.userId, 'SESSION_TIMEOUT', 'session', null, { durationSeconds: seconds(s.startedAt, s.lastSeenAt) }, {
    createdAt: s.lastSeenAt,
    ip: s.ipAddress,
  })

/** Abre a sessão no login e devolve o identificador guardado no token. */
export async function startSession(userId: number): Promise<string> {
  const loginId = randomUUID()
  try {
    const { ip, userAgent } = await requestInfo()
    await prisma.userSession.create({ data: { userId, loginId, ipAddress: ip, userAgent } })
  } catch (e) {
    console.error('START_SESSION', e)
  }
  await audit(userId, 'LOGIN', 'session', null)
  return loginId
}

/** Tokens emitidos antes deste recurso não têm loginId. */
const resolveLoginId = (userId: number, loginId?: string | null) => loginId || `legacy-${userId}`

export async function touchSession(userId: number, rawLoginId?: string | null) {
  const loginId = resolveLoginId(userId, rawLoginId)
  const { ip, userAgent } = await requestInfo()
  const timeout = await timeoutMs()

  const result = await prisma.$transaction(async (tx) => {
    // Várias abas enviam sinal ao mesmo tempo: serializa por login.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${loginId}))`
    const now = new Date()
    const last = await tx.userSession.findFirst({ where: { userId, loginId }, orderBy: { startedAt: 'desc' } })
    if (last?.endReason === 'LOGOUT') return null

    if (last && !last.endedAt && now.getTime() - last.lastSeenAt.getTime() < timeout) {
      await tx.userSession.update({ where: { id: last.id }, data: { lastSeenAt: now } })
      return null
    }

    let expired: Closed | null = null
    if (last && !last.endedAt) {
      const { count } = await tx.userSession.updateMany({
        where: { id: last.id, endedAt: null },
        data: { endedAt: last.lastSeenAt, endReason: 'TIMEOUT' },
      })
      if (count) expired = last
    }
    await tx.userSession.create({ data: { userId, loginId, ipAddress: ip, userAgent } })
    return { expired }
  })

  if (!result) return
  if (result.expired) await logTimeout(result.expired)
  await audit(userId, 'SESSION_RESUME', 'session', null)
}

export async function endSession(userId: number, rawLoginId?: string | null) {
  const loginId = resolveLoginId(userId, rawLoginId)
  let durationSeconds: number | undefined
  try {
    await touchSession(userId, rawLoginId)
    const open = await prisma.userSession.findFirst({ where: { userId, loginId, endedAt: null }, orderBy: { startedAt: 'desc' } })
    if (open) {
      const now = new Date()
      await prisma.userSession.update({ where: { id: open.id }, data: { endedAt: now, lastSeenAt: now, endReason: 'LOGOUT' } })
      durationSeconds = seconds(open.startedAt, now)
    }
  } catch (e) {
    console.error('END_SESSION', e)
  }
  await audit(userId, 'LOGOUT', 'session', null, { durationSeconds })
}

/** Encerra sessões abandonadas (navegador fechado sem logout). Chamado ao consultar os logs. */
export async function closeStaleSessions() {
  const cutoff = new Date(Date.now() - (await timeoutMs()))
  const stale = await prisma.userSession.findMany({ where: { endedAt: null, lastSeenAt: { lt: cutoff } }, take: 500 })
  for (const s of stale) {
    const { count } = await prisma.userSession.updateMany({
      where: { id: s.id, endedAt: null, lastSeenAt: s.lastSeenAt },
      data: { endedAt: s.lastSeenAt, endReason: 'TIMEOUT' },
    })
    if (count) await logTimeout(s)
  }
}
