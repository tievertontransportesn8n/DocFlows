import { prisma } from '@/lib/db'
import { DEFAULT_LOG_SETTINGS, type LogSettingsValues } from '@/lib/audit-catalog'

const select = { retentionDays: true, sessionTimeoutMinutes: true, recordKanban: true, recordReminders: true } as const

/** Configurações dos logs (linha única, id 1). Sem linha salva, valem os padrões. */
export async function getLogSettings(): Promise<LogSettingsValues> {
  return (await prisma.logSettings.findUnique({ where: { id: 1 }, select })) ?? DEFAULT_LOG_SETTINGS
}

export const saveLogSettings = (data: LogSettingsValues): Promise<LogSettingsValues> =>
  prisma.logSettings.upsert({ where: { id: 1 }, create: { id: 1, ...data }, update: data, select })
