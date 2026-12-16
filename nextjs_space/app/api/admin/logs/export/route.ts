export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { stringify } from 'csv/sync'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { KIND_LABELS, LOG_ACTIONS, screenLabel, type LogMetadata } from '@/lib/audit-catalog'
import { activityQuery, activityWhere, sessionsQuery, sessionsWhere } from '@/lib/log-filters'
import { formatDuration, sessionSeconds, sessionStatus } from '@/lib/log-format'
import { maintainLogs } from '@/lib/log-maintenance'

const MAX_ROWS = 50_000

function dateFormatter(timeZone: string | null) {
  const options = { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' } as const
  let format: Intl.DateTimeFormat
  try {
    format = new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: timeZone || 'America/Sao_Paulo' })
  } catch {
    format = new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'America/Sao_Paulo' })
  }
  // Sem vírgula, o Excel em português reconhece como data
  return (d: Date | null) => (d ? format.format(d).replace(',', '') : '')
}

/** Exporta o resultado dos filtros atuais em CSV compatível com o Excel em português. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  await maintainLogs()
  const params = req.nextUrl.searchParams
  const sessions = params.get('view') === 'sessions'
  const when = dateFormatter(params.get('tz'))
  let rows: string[][]
  let total: number

  if (sessions) {
    const where = sessionsWhere(params)
    const [items, count] = await Promise.all([
      prisma.userSession.findMany({ ...sessionsQuery, where, take: MAX_ROWS }),
      prisma.userSession.count({ where }),
    ])
    total = count
    rows = [
      ['Usuário', 'Login', 'Início', 'Fim', 'Tempo de sessão', 'Situação', 'IP'],
      ...items.map((s) => [
        s.user.name, s.user.username ?? '', when(s.startedAt), when(s.endedAt), formatDuration(sessionSeconds(s)), sessionStatus(s), s.ipAddress ?? '',
      ]),
    ]
  } else {
    const where = activityWhere(params)
    const [items, count] = await Promise.all([
      prisma.auditLog.findMany({ ...activityQuery, where, take: MAX_ROWS }),
      prisma.auditLog.count({ where }),
    ])
    total = count
    rows = [
      ['Data e hora', 'Usuário', 'Login', 'Tela', 'Tipo', 'Ação', 'Item', 'Detalhes', 'Alterações', 'Tempo de sessão', 'IP'],
      ...items.map((log) => {
        const info = LOG_ACTIONS[log.action]
        const data = (log.metadata ?? {}) as LogMetadata
        return [
          when(log.createdAt),
          log.user?.name ?? 'Não identificado',
          log.user?.username ?? '',
          screenLabel(log.screen),
          info ? KIND_LABELS[info.kind] : '',
          info?.label ?? log.action,
          data.name ?? '',
          data.details ?? '',
          (data.changes ?? []).map((c) => `${c.field}: ${c.from ?? 'vazio'} → ${c.to ?? 'vazio'}`).join(' | '),
          typeof data.durationSeconds === 'number' ? formatDuration(data.durationSeconds) : '',
          log.ipAddress ?? '',
        ]
      }),
    ]
  }

  // escape_formulas: impede que um nome iniciado por "=" vire fórmula no Excel
  const csv = stringify(rows, { delimiter: ';', bom: true, record_delimiter: 'windows', escape_formulas: true })
  const exported = rows.length - 1
  await audit(user.id, 'EXPORT_LOGS', 'audit_log', null, { details: `${sessions ? 'Sessões' : 'Atividades'} · ${exported} registro(s)` })

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="logs-${sessions ? 'sessoes' : 'atividades'}.csv"`,
      'Cache-Control': 'no-store',
      'X-Exported-Rows': String(exported),
      'X-Total-Rows': String(total),
    },
  })
}
