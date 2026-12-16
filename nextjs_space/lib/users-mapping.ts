import { assertReadOnlySql, createPool, describeQueryError, type DataSourceConfig, type QueryResult } from '@/lib/external-db'

export type UserFieldMapping = { columnName: string; label: string; fieldType: string; sqlExpression: string | null; isVisible: boolean; isEditable: boolean; sortOrder: number }
const sensitive = /password|senha|hash|token|secret/i

export function validateUserField(body: Record<string, unknown>): UserFieldMapping {
  const columnName = String(body.columnName ?? '').trim()
  const label = String(body.label ?? '').trim()
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(columnName)) throw new Error('Chave inválida. Use letras, números e sublinhado, começando por letra ou sublinhado.')
  if (!label || label.length > 120) throw new Error('Informe um rótulo de até 120 caracteres.')
  const sqlExpression = body.sqlExpression ? assertReadOnlySql(String(body.sqlExpression)) : null
  const sortOrder = Number(body.sortOrder ?? 0)
  if (!Number.isSafeInteger(sortOrder)) throw new Error('Ordem inválida.')
  return { columnName, label, fieldType: String(body.fieldType || 'text').slice(0, 30), sqlExpression,
    isVisible: sensitive.test(columnName) ? false : !!body.isVisible, isEditable: !!body.isEditable, sortOrder }
}

/** One bounded, read-only transaction; field SQL is a scalar subquery correlated by :id. */
export async function queryUsers(cfg: DataSourceConfig, baseSql: string, fields: UserFieldMapping[]): Promise<QueryResult> {
  const sql = assertReadOnlySql(baseSql)
  const pool = createPool(cfg)
  const client = await pool.connect().catch(async (e) => { await pool.end(); throw e })
  try {
    await client.query('BEGIN READ ONLY')
    const base = await client.query(`SELECT * FROM (\n${sql}\n) AS docflows_source LIMIT 501`)
    const columns = base.fields.map(f => f.name)
    const mapped = fields.filter(f => f.sqlExpression && f.isVisible && !sensitive.test(f.columnName))
    for (const field of mapped) {
      validateUserField(field)
      if (/(?<!:):id\b/.test(field.sqlExpression!) && !columns.includes('id')) throw new Error('O SQL da listagem deve retornar id para usar :id nos campos.')
    }
    const projections = mapped.map(f => {
      const expression = assertReadOnlySql(f.sqlExpression!).replace(/(?<!:):id\b/g, 'docflows_source."id"')
      return `(\n${expression}\n) AS "${f.columnName}"`
    })
    const result = projections.length ? await client.query(`SELECT docflows_source.*, ${projections.join(', ')} FROM (SELECT * FROM (\n${sql}\n) AS source_rows LIMIT 501) AS docflows_source`) : base
    await client.query('COMMIT')
    const hidden = new Set(fields.filter(f => !f.isVisible).map(f => f.columnName))
    const rows = result.rows.slice(0, 500).map(row => Object.fromEntries(Object.entries(row).filter(([key]) => !sensitive.test(key) && !hidden.has(key))))
    return { rows, columns, rowCount: rows.length, truncated: result.rows.length > 500 }
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {})
    throw describeQueryError(e, cfg)
  } finally { client.release(); await pool.end() }
}
