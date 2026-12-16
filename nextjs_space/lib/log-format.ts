export function formatDuration(total: number) {
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  if (h) return `${h} h ${m} min`
  if (m) return `${m} min`
  return `${total} s`
}

type SessionTimes = { startedAt: string | Date; lastSeenAt: string | Date; endedAt: string | Date | null }

export const sessionSeconds = (s: SessionTimes) =>
  Math.max(0, Math.round((new Date(s.endedAt ?? s.lastSeenAt).getTime() - new Date(s.startedAt).getTime()) / 1000))

export const sessionStatus = (s: { endedAt: unknown; endReason: string | null }) =>
  !s.endedAt ? 'Em andamento' : s.endReason === 'LOGOUT' ? 'Saiu do sistema' : 'Encerrada sem logout'
