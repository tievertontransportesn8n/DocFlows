export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { LOG_ACTIONS } from '@/lib/audit-catalog'
import { PROGRESS_LABEL } from '@/lib/kanban'
import { getLogSettings } from '@/lib/log-settings'

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)

const PROGRESS = Object.values(PROGRESS_LABEL)

/** No Kanban só passam detalhes sem nomes: quantidade de tarefas ou mudança de situação. */
function kanbanDetails(v: unknown) {
  const details = text(v, 300)
  if (!details) return undefined
  if (/^\d+ tarefa\(s\)$/.test(details)) return details
  const parts = details.split(' → ')
  return parts.length === 2 && parts.every((p) => PROGRESS.includes(p)) ? details : undefined
}

/** Recebe ações feitas só no navegador. O usuário vem sempre da sessão. */
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const action = String(body?.action ?? '')
  if (!Object.keys(LOG_ACTIONS).includes(action) || !LOG_ACTIONS[action].client) {
    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  }
  const { screen, hideName } = LOG_ACTIONS[action]
  const settings = await getLogSettings()
  if ((screen === 'kanban' && !settings.recordKanban) || (screen === 'lembretes' && !settings.recordReminders)) {
    return NextResponse.json({ ok: true })
  }
  await audit(user.id, action, screen!, null, {
    name: hideName ? undefined : text(body.name, 200),
    details: screen === 'kanban' ? kanbanDetails(body.details) : text(body.details, 300),
  })
  return NextResponse.json({ ok: true })
}
