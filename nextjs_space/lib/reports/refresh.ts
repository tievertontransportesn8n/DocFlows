/**
 * Limite de consultas, cópia dos dados e atualização automática dos relatórios com banco. Somente servidor.
 *
 * Regras:
 *  - Quem abre o relatório lê a cópia (snapshot) guardada no DocFlows: não consulta o banco.
 *  - O banco só é consultado ao atualizar (botão) ou em período ainda sem cópia, e cada consulta conta no limite do dia.
 *  - Os horários automáticos têm vaga reservada: consultas manuais não tiram o lugar delas.
 *  - O dia vira à meia-noite de Brasília.
 */
import { prisma } from '@/lib/db'
import { loadDataSource } from '@/lib/external-db'
import { defaultSql, MAX_ROWS, paramsFor, prepareSql, runQuery } from '@/lib/reports/sql-report'

export const MAX_LIMIT = 50
export const DEFAULT_LIMIT = 5
/** Depois deste prazo, um horário automático perdido (servidor desligado) não roda mais. */
const GRACE_MINUTES = 60
const KEEP_DAYS = 3
const DAY_MS = 86_400_000

const brasilia = () => new Date(Date.now() - 3 * 3_600_000)
export const brDate = () => brasilia().toISOString().slice(0, 10)
const brTime = () => brasilia().toISOString().slice(11, 16)
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5))

/** Período padrão do relatório: os últimos 31 dias, incluindo hoje. */
export function defaultPeriod() {
  const to = brDate()
  return { from: new Date(Date.parse(to) - 30 * DAY_MS).toISOString().slice(0, 10), to }
}

/** Aceita só horários "HH:MM" válidos, sem repetição, em ordem. */
export function parseTimes(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const ok = value.filter((v): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v))
  return [...new Set(ok)].sort()
}

type ReportRow = {
  id: number
  kind: string
  baseSql: string | null
  dataSourceId: number | null
  refreshLimit: number
  autoRefresh: boolean
  autoTimes: unknown
}

export type SlotState = 'done' | 'pending' | 'missed'
export type RefreshMeta = {
  limit: number
  used: number
  /** Consultas manuais ainda permitidas hoje (já descontadas as vagas dos horários automáticos que faltam). */
  manualLeft: number
  autoRefresh: boolean
  times: { time: string; state: SlotState }[]
  nextAuto: string | null
  fetchedAt: string | null
  fromCache: boolean
}

/** Situação do dia: quantas consultas foram feitas, quantas faltam e como estão os horários automáticos. */
export async function dayStatus(report: ReportRow): Promise<Omit<RefreshMeta, 'fetchedAt' | 'fromCache'>> {
  const day = brDate()
  const runs = await prisma.reportRun.findMany({ where: { reportId: report.id, runDate: day }, select: { slot: true } })
  const done = new Set(runs.flatMap((r) => (r.slot ? [r.slot] : [])))
  const now = minutes(brTime())
  const times = (report.autoRefresh ? parseTimes(report.autoTimes) : []).map((time) => ({
    time,
    state: (done.has(time) ? 'done' : now < minutes(time) + GRACE_MINUTES ? 'pending' : 'missed') as SlotState,
  }))
  const pending = times.filter((t) => t.state === 'pending').length
  const used = runs.length
  return {
    limit: report.refreshLimit,
    used,
    manualLeft: Math.max(0, report.refreshLimit - used - pending),
    autoRefresh: report.autoRefresh,
    times,
    nextAuto: times.find((t) => t.state === 'pending' && now <= minutes(t.time))?.time ?? null,
  }
}

const inFlight = new Map<string, Promise<unknown>>()

/**
 * Consulta o banco, registra a execução no contador e guarda a cópia. Consultas iguais e simultâneas viram uma só.
 * Devolve null quando um horário automático já foi executado por outra instância.
 */
export async function refreshSnapshot(
  report: ReportRow,
  period: { from: string; to: string },
  origin: { kind: 'MANUAL' | 'AUTO'; userId?: number; slot?: string },
) {
  const key = `${report.id}|${period.from}|${period.to}`
  const running = inFlight.get(key)
  if (running) return running as Promise<Awaited<ReturnType<typeof run>> | null>
  const job = run().finally(() => inFlight.delete(key))
  inFlight.set(key, job)
  return job

  async function run() {
    // A linha de execução é gravada antes da consulta: conta mesmo se der erro e impede horário automático duplicado
    let runRow
    try {
      runRow = await prisma.reportRun.create({
        data: { reportId: report.id, runDate: brDate(), origin: origin.kind, slot: origin.slot ?? null, userId: origin.userId ?? null, periodFrom: period.from, periodTo: period.to },
      })
    } catch (e: any) {
      if (e?.code === 'P2002') return null
      throw e
    }
    try {
      const rawSql = report.baseSql?.trim() || defaultSql(report.kind)
      if (!rawSql || !report.dataSourceId) throw new Error('O relatório não tem SQL ou conexão configurada.')
      const sql = prepareSql(rawSql)
      const cfg = await loadDataSource(report.dataSourceId)
      const { columns, rows } = await runQuery(cfg, sql, paramsFor(sql, period.from, period.to))
      const limited = rows.length > MAX_ROWS
      const data = {
        columns, rows: (limited ? rows.slice(0, MAX_ROWS) : rows) as any, limited,
        usesPeriod: /\$[12]\b/.test(sql), fetchedAt: new Date(),
      }
      const snapshot = await prisma.reportSnapshot.upsert({
        where: { reportId_periodFrom_periodTo: { reportId: report.id, periodFrom: period.from, periodTo: period.to } },
        create: { reportId: report.id, periodFrom: period.from, periodTo: period.to, ...data },
        update: data,
      })
      await prisma.reportRun.update({ where: { id: runRow.id }, data: { rowCount: rows.length } })
      // Cópias antigas saem para o banco do DocFlows não crescer sem limite
      await prisma.reportSnapshot.deleteMany({ where: { reportId: report.id, fetchedAt: { lt: new Date(Date.now() - KEEP_DAYS * DAY_MS) } } })
      return snapshot
    } catch (e: any) {
      await prisma.reportRun.update({ where: { id: runRow.id }, data: { ok: false, error: String(e?.message ?? e).slice(0, 400) } }).catch(() => {})
      throw e
    }
  }
}

/** Apaga as cópias do relatório (usar quando o SQL, o mapeamento ou a conexão mudam). */
export const clearSnapshots = (reportId: number) => prisma.reportSnapshot.deleteMany({ where: { reportId } })

/** Roda os horários automáticos que venceram. Chamado a cada minuto pelo agendador. */
export async function runDueSchedules() {
  const reports = await prisma.report.findMany({ where: { isActive: true, autoRefresh: true, dataSourceId: { not: null } } })
  const now = minutes(brTime())
  for (const report of reports) {
    const status = await dayStatus(report)
    let used = status.used
    for (const slot of status.times) {
      if (slot.state !== 'pending' || now < minutes(slot.time)) continue
      if (used >= report.refreshLimit) break
      try {
        await refreshSnapshot(report, defaultPeriod(), { kind: 'AUTO', slot: slot.time })
        used++
      } catch (e: any) {
        used++ // a tentativa foi registrada e conta no limite
        console.error(`REPORT_AUTO ${report.id} ${slot.time}:`, e?.message)
      }
    }
  }
}
