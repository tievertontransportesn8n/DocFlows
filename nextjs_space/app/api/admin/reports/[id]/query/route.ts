export const dynamic = 'force-dynamic'
export const maxDuration = 90

import { NextResponse } from 'next/server'
import { audit } from '@/lib/audit'
import { prisma } from '@/lib/db'
import { REPORT_KINDS, type ReportKind } from '@/lib/report-kinds'
import { isFieldType, mergeFields, type ReportField } from '@/lib/reports/fields'
import { clearSnapshots } from '@/lib/reports/refresh'
import { defaultSql, probeQuery } from '@/lib/reports/sql-report'
import { getCurrentUser } from '@/lib/screen-access'

type Ctx = { params: Promise<{ id: string }> }

async function load(ctx: Ctx) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return { error: NextResponse.json({ error: 'Acesso negado.' }, { status: 403 }) }
  const id = Number((await ctx.params).id)
  const report = Number.isSafeInteger(id) ? await prisma.report.findUnique({ where: { id } }) : null
  if (!report || !REPORT_KINDS[report.kind as ReportKind]?.needsDatabase || !report.dataSourceId) {
    return { error: NextResponse.json({ error: 'Este relatório não usa banco de dados.' }, { status: 404 }) }
  }
  return { user, report }
}

/** Situação atual: SQL salvo (ou o padrão do tipo) e mapeamento das colunas. */
export async function GET(_req: Request, ctx: Ctx) {
  const r = await load(ctx)
  if ('error' in r) return r.error
  const sql = r.report.baseSql?.trim() || defaultSql(r.report.kind) || ''
  return NextResponse.json({ baseSql: sql, isDefault: !r.report.baseSql?.trim(), fields: Array.isArray(r.report.columns) ? r.report.columns : [] })
}

/** Testa o SQL no banco integrado (poucas linhas) e devolve as colunas com o mapeamento atual. */
export async function POST(req: Request, ctx: Ctx) {
  const r = await load(ctx)
  if ('error' in r) return r.error
  const body = await req.json().catch(() => null)
  const baseSql = String(body?.baseSql ?? '').trim()
  if (!baseSql) return NextResponse.json({ error: 'Informe o SQL do relatório.' }, { status: 400 })
  try {
    const probe = await probeQuery(r.report.dataSourceId!, baseSql, r.report.kind)
    return NextResponse.json({ ...probe, fields: mergeFields(Array.isArray(body?.fields) ? body.fields : r.report.columns, probe.columns, probe.sample[0]) })
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? 'A consulta falhou.').slice(0, 400) }, { status: 400 })
  }
}

/** Salva o SQL e o mapeamento. Só salva se o SQL rodar e devolver as colunas que o tipo exige. */
export async function PUT(req: Request, ctx: Ctx) {
  const r = await load(ctx)
  if ('error' in r) return r.error
  const body = await req.json().catch(() => null)
  const baseSql = String(body?.baseSql ?? '').trim()
  if (!baseSql) return NextResponse.json({ error: 'Informe o SQL do relatório.' }, { status: 400 })
  let probe
  try {
    probe = await probeQuery(r.report.dataSourceId!, baseSql, r.report.kind)
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message ?? 'A consulta falhou.').slice(0, 400) }, { status: 400 })
  }
  if (probe.missing.length) {
    return NextResponse.json({ error: `O SQL precisa devolver as colunas: ${probe.missing.join(', ')}.` }, { status: 400 })
  }

  const sent: Partial<ReportField>[] = Array.isArray(body?.fields) ? body.fields : []
  const fields = mergeFields(
    sent.filter((f) => f && isFieldType(f.type)),
    probe.columns,
    probe.sample[0],
  )
  const isDefault = baseSql === defaultSql(r.report.kind)?.trim()
  await prisma.report.update({ where: { id: r.report.id }, data: { baseSql: isDefault ? null : baseSql, columns: fields as any } })
  await clearSnapshots(r.report.id) // novo SQL ou mapeamento: os dados guardados são do SQL antigo
  await audit(r.user.id, 'UPDATE_REPORT', 'report', r.report.id, { name: r.report.name, details: 'SQL e mapeamento (F2)' })
  return NextResponse.json({ ok: true, fields })
}
