import { prisma } from '@/lib/db'
import { getLogSettings } from '@/lib/log-settings'
import { closeStaleSessions } from '@/lib/user-sessions'

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000
const state = globalThis as unknown as { lastLogMaintenance?: number }

/** Encerra sessões abandonadas e apaga os registros fora do prazo de guarda. */
export async function maintainLogs() {
  state.lastLogMaintenance = Date.now()
  try {
    await closeStaleSessions()
    const { retentionDays } = await getLogSettings()
    if (!retentionDays) return // 0 = guardar para sempre
    const cutoff = new Date(Date.now() - retentionDays * DAY_MS)
    await prisma.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } })
    await prisma.userSession.deleteMany({ where: { endedAt: { lt: cutoff } } })
  } catch (e) {
    console.error('LOG_MAINTENANCE', e)
  }
}

/** Chamado pelo sinal de presença: limpa mesmo que ninguém abra a tela de logs. */
export async function maintainLogsHourly() {
  if (Date.now() - (state.lastLogMaintenance ?? 0) > HOUR_MS) await maintainLogs()
}
