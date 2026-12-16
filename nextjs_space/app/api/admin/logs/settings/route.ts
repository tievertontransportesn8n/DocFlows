export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/screen-access'
import { audit, listChanges } from '@/lib/audit'
import { RETENTION_OPTIONS, SESSION_TIMEOUT_OPTIONS, retentionLabel } from '@/lib/audit-catalog'
import { getLogSettings, saveLogSettings } from '@/lib/log-settings'
import { maintainLogs } from '@/lib/log-maintenance'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  return NextResponse.json(await getLogSettings())
}

export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (
    !RETENTION_OPTIONS.some((o) => o.value === body?.retentionDays) ||
    !SESSION_TIMEOUT_OPTIONS.includes(body?.sessionTimeoutMinutes) ||
    typeof body.recordKanban !== 'boolean' ||
    typeof body.recordReminders !== 'boolean'
  ) {
    return NextResponse.json({ error: 'Configuração inválida.' }, { status: 400 })
  }

  const before = await getLogSettings()
  const saved = await saveLogSettings({
    retentionDays: body.retentionDays,
    sessionTimeoutMinutes: body.sessionTimeoutMinutes,
    recordKanban: body.recordKanban,
    recordReminders: body.recordReminders,
  })
  const changes = listChanges([
    ['Guardar por', retentionLabel(before.retentionDays), retentionLabel(saved.retentionDays)],
    ['Encerrar sessão sem sinal após', `${before.sessionTimeoutMinutes} min`, `${saved.sessionTimeoutMinutes} min`],
    ['Registrar Kanban', before.recordKanban, saved.recordKanban],
    ['Registrar Lembretes', before.recordReminders, saved.recordReminders],
  ])
  if (changes.length) await audit(user.id, 'UPDATE_LOG_SETTINGS', 'log_settings', 1, { changes })
  await maintainLogs()
  return NextResponse.json(saved)
}
