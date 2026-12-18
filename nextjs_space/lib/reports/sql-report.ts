/** Execução do SQL de um relatório no banco integrado. Usado somente no servidor. */
import { assertReadOnlySql, describeQueryError, loadDataSource, openReadOnly, type DataSourceConfig } from '@/lib/external-db'
import type { ReportKind } from '@/lib/report-kinds'
import { MANIFESTOS_SQL } from '@/lib/reports/manifestos-sql'
import { MANIFESTOS_COLUMNS } from '@/lib/reports/manifestos'

export const QUERY_TIMEOUT_MS = 90_000
export const MAX_ROWS = 5000

/** SQL de fábrica de cada tipo (só os relatórios prontos têm). */
export function defaultSql(kind: string): string | null {
  return kind === 'MANIFESTOS_REPRESENTANTE' ? MANIFESTOS_SQL : null
}

/** Colunas que o relatório pronto precisa receber para montar a tela. */
export function requiredColumns(kind: string): string[] {
  return kind === 'MANIFESTOS_REPRESENTANTE' ? MANIFESTOS_COLUMNS : []
}

/**
 * Remove comentários (-- e /* *\/) fora de textos entre aspas. O que é validado é exatamente
 * o que é executado, e palavras de comentários não disparam o bloqueio de comandos.
 */
export function stripSqlComments(sql: string): string {
  let out = ''
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i]
    const next = sql[i + 1]
    if (c === "'" || c === '"') {
      let j = i + 1
      while (j < sql.length) {
        if (sql[j] === c) {
          if (sql[j + 1] === c) { j += 2; continue } // aspas dobradas continuam o mesmo texto
          break
        }
        j++
      }
      out += sql.slice(i, j + 1)
      i = j
    } else if (c === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++
      out += '\n'
    } else if (c === '/' && next === '*') {
      const close = sql.indexOf('*/', i + 2)
      i = close === -1 ? sql.length : close + 1
      out += ' '
    } else {
      out += c
    }
  }
  return out
}

/** SQL pronto para executar: sem comentários, uma única consulta de leitura. */
export function prepareSql(sql: string): string {
  return assertReadOnlySql(stripSqlComments(sql)).trim()
}

/** $1 = data inicial e $2 = data final. Só envia os parâmetros que a consulta usa. */
export function paramsFor(sql: string, from: string, to: string): unknown[] {
  const used = [...sql.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]))
  const max = used.length ? Math.max(...used) : 0
  if (max > 2) throw new Error('A consulta aceita somente $1 (data inicial) e $2 (data final).')
  return [from, to].slice(0, max)
}

export async function runQuery(cfg: DataSourceConfig, sql: string, params: unknown[], timeoutMs = QUERY_TIMEOUT_MS) {
  const conn = await openReadOnly(cfg, timeoutMs)
  try {
    return await conn.query(sql, params)
  } catch (e) {
    throw describeQueryError(e, cfg)
  } finally {
    await conn.close()
  }
}

/** Roda a consulta de forma leve (só as primeiras linhas, período de um dia) para conferir colunas e erros. */
export async function probeQuery(dataSourceId: number, rawSql: string, kind: ReportKind | string) {
  const cfg = await loadDataSource(dataSourceId)
  if (cfg.type !== 'postgresql') throw new Error('Os relatórios usam conexões PostgreSQL.')
  const sql = prepareSql(rawSql)
  const today = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10)
  const params = paramsFor(sql, today, today)
  const { columns, rows } = await runQuery(cfg, `SELECT * FROM (\n${sql}\n) AS amostra LIMIT 10`, params, 60_000)
  const missing = requiredColumns(kind).filter((c) => !columns.includes(c))
  return { columns, sample: rows, missing, usesPeriod: params.length > 0 }
}
