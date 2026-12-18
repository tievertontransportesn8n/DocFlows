export const dynamic = 'force-dynamic'
export const maxDuration = 120

import { NextResponse } from 'next/server'
import { audit } from '@/lib/audit'
import { prisma } from '@/lib/db'
import { canUseModule } from '@/lib/modules'
import { getSessionUser } from '@/lib/permissions'
import { isBuiltInReport } from '@/lib/report-kinds'
import { visibleReports } from '@/lib/reports'
import { mergeFields } from '@/lib/reports/fields'
import { dayStatus, refreshSnapshot } from '@/lib/reports/refresh'
import { defaultSql } from '@/lib/reports/sql-report'
import { getCurrentUser } from '@/lib/screen-access'

const MAX_DAYS = 92
const DAY_MS = 86_400_000

const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))
const iso = (d: Date) => d.toISOString().slice(0, 10)

/** Dados do relatório no período pedido. O SQL vem do cadastro do relatório (mapeado com F2). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user || !canUseModule(await getSessionUser(), 'RELATORIOS')) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  // A liberação é conferida a cada consulta: quem perdeu o acesso deixa de receber os dados
  const id = Number((await ctx.params).id)
  const report = (await visibleReports(user)).find((r) => r.id === id)
  if (!report || !report.dataSourceId || !(isBuiltInReport(report.kind) || report.kind === 'TABELA_SQL')) {
    return NextResponse.json({ error: 'Relatório não encontrado.' }, { status: 404 })
  }
  const rawSql = report.baseSql?.trim() || defaultSql(report.kind)
  if (!rawSql) return NextResponse.json({ error: 'Este relatório ainda não tem SQL. Peça ao administrador para mapear (F2).' }, { status: 409 })

  const search = new URL(req.url).searchParams
  const today = new Date(Date.now() - 3 * 3_600_000) // data de Brasília
  const to = isDate(search.get('to')) ? search.get('to')! : iso(today)
  const from = isDate(search.get('from')) ? search.get('from')! : iso(new Date(Date.parse(to) - 30 * DAY_MS))
  if (from > to) return NextResponse.json({ error: 'A data inicial é maior que a final.' }, { status: 400 })
  if ((Date.parse(to) - Date.parse(from)) / DAY_MS + 1 > MAX_DAYS) {
    return NextResponse.json({ error: `Escolha um período de até ${MAX_DAYS} dias.` }, { status: 400 })
  }

  const wantRefresh = search.get('refresh') === '1'
  try {
    let snapshot = await prisma.reportSnapshot.findUnique({ where: { reportId_periodFrom_periodTo: { reportId: report.id, periodFrom: from, periodTo: to } } })
    let status = await dayStatus(report)
    let queried = false
    let notice: string | null = null

    // Só consulta o banco ao atualizar ou quando o período ainda não tem cópia; sempre dentro do limite do dia
    if (!snapshot || wantRefresh) {
      if (status.manualLeft <= 0) {
        const reserved = status.limit - status.used > 0 ? ' O restante do dia está reservado para as atualizações automáticas.' : ''
        const message = `Limite de ${status.limit} atualizações por dia atingido (${status.used}/${status.limit}).${reserved}`
        if (!snapshot) return NextResponse.json({ error: `${message} Não há dados guardados para este período.`, meta: { ...status, fetchedAt: null, fromCache: false } }, { status: 429 })
        notice = message
      } else {
        snapshot = (await refreshSnapshot(report, { from, to }, { kind: 'MANUAL', userId: user.id })) ?? snapshot
        queried = true
        status = await dayStatus(report)
      }
    }
    if (!snapshot) return NextResponse.json({ error: 'Não foi possível obter os dados.' }, { status: 502 })

    await audit(user.id, 'VIEW_REPORT', 'report', report.id, { name: report.name, details: `${from} a ${to}${queried ? ' (consultou o banco)' : ''}` })
    const columns = snapshot.columns as string[]
    const rows = snapshot.rows as Record<string, any>[]
    return NextResponse.json({
      from, to, rows,
      limited: snapshot.limited,
      usesPeriod: snapshot.usesPeriod,
      fields: mergeFields(report.columns, columns, rows[0]),
      notice,
      meta: { ...status, fetchedAt: snapshot.fetchedAt.toISOString(), fromCache: !queried },
    })
  } catch (e: any) {
    console.error('REPORT_QUERY', e?.message)
    const status = await dayStatus(report).catch(() => null)
    return NextResponse.json({ error: String(e?.message ?? 'A consulta falhou.').slice(0, 400), meta: status && { ...status, fetchedAt: null, fromCache: false } }, { status: 502 })
  }
}
