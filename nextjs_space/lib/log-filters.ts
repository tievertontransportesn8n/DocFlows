import type { Prisma } from '@prisma/client'
import { LOG_ACTIONS } from '@/lib/audit-catalog'

export const LOGS_PAGE_SIZE = 50

const date = (v: string | null) => {
  const d = v ? new Date(v) : null
  return d && !Number.isNaN(d.getTime()) ? d : null
}
const positive = (v: string | null) => {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 && n <= 1_000_000 ? n : null
}

export const parsePage = (p: URLSearchParams) => positive(p.get('page')) ?? 1

/** `from` inclusivo, `to` exclusivo. */
function common(p: URLSearchParams) {
  return { userId: positive(p.get('userId')), from: date(p.get('from')), to: date(p.get('to')) }
}

export function activityWhere(p: URLSearchParams): Prisma.AuditLogWhereInput {
  const { userId, from, to } = common(p)
  const screen = p.get('screen')
  const kind = p.get('kind')
  return {
    ...(screen ? { screen } : {}),
    ...(userId ? { userId } : {}),
    ...(kind ? { action: { in: Object.keys(LOG_ACTIONS).filter((a) => LOG_ACTIONS[a].kind === kind) } } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
  }
}

/** Sessões que tocam o período, mesmo que tenham começado antes dele. */
export function sessionsWhere(p: URLSearchParams): Prisma.UserSessionWhereInput {
  const { userId, from, to } = common(p)
  return {
    ...(userId ? { userId } : {}),
    ...(from ? { lastSeenAt: { gte: from } } : {}),
    ...(to ? { startedAt: { lt: to } } : {}),
  }
}

const user = { select: { id: true, name: true, username: true } } as const

export const activityQuery = {
  orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  select: { id: true, action: true, screen: true, metadata: true, ipAddress: true, createdAt: true, user },
} satisfies Prisma.AuditLogFindManyArgs

export const sessionsQuery = {
  orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
  select: { id: true, startedAt: true, lastSeenAt: true, endedAt: true, endReason: true, ipAddress: true, user },
} satisfies Prisma.UserSessionFindManyArgs
