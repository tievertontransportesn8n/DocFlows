import { Pool } from 'pg'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'

export type DataSourceConfig = {
  host: string
  port: number
  database: string
  username: string
  password: string
  ssl: boolean
}

export type QueryResult = {
  columns: string[]
  rows: Record<string, unknown>[]
  rowCount: number
  truncated: boolean
}

const MAX_ROWS = 500
const STATEMENT_TIMEOUT_MS = 15000

/** Cria um pool efêmero para o banco externo configurado. */
export function createPool(cfg: DataSourceConfig): Pool {
  return new Pool({
    host: cfg.host,
    port: cfg.port,
    database: cfg.database,
    user: cfg.username,
    password: cfg.password,
    ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
    max: 2,
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 5000,
    statement_timeout: STATEMENT_TIMEOUT_MS,
    query_timeout: STATEMENT_TIMEOUT_MS,
  })
}

/** Testa a conexão com um banco externo. */
export async function testConnection(cfg: DataSourceConfig): Promise<{ ok: boolean; message: string; version?: string }> {
  const pool = createPool(cfg)
  try {
    const res = await pool.query('SELECT version() AS version')
    return { ok: true, message: 'Conexão estabelecida com sucesso.', version: String(res.rows[0]?.version ?? '') }
  } catch (err: any) {
    return { ok: false, message: err?.message ? String(err.message).slice(0, 400) : 'Falha ao conectar.' }
  } finally {
    await pool.end().catch(() => {})
  }
}

/**
 * Valida se o SQL informado é uma consulta de leitura segura.
 * Bloqueia múltiplos comandos e qualquer DDL/DML.
 */
export function assertReadOnlySql(sql: string): string {
  const trimmed = sql.trim().replace(/;+\s*$/, '')
  if (!trimmed) throw new Error('A consulta SQL está vazia.')
  if (trimmed.includes(';')) throw new Error('Apenas um comando SELECT é permitido (sem ponto e vírgula).')
  const first = trimmed.replace(/^\s*\(+/, '').slice(0, 12).toUpperCase()
  if (!first.startsWith('SELECT') && !first.startsWith('WITH')) {
    throw new Error('Apenas consultas SELECT (ou WITH ... SELECT) são permitidas.')
  }
  const forbidden = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|COPY|CALL|DO|VACUUM|REINDEX|MERGE)\b/i
  if (forbidden.test(trimmed)) {
    throw new Error('A consulta contém um comando não permitido. Use apenas leitura.')
  }
  return trimmed
}

/** Executa uma consulta de leitura com limite de linhas. */
export async function runReadOnlyQuery(cfg: DataSourceConfig, sql: string, params: unknown[] = []): Promise<QueryResult> {
  const safeSql = assertReadOnlySql(sql)
  const pool = createPool(cfg)
  try {
    const wrapped = `SELECT * FROM (${safeSql}) AS docflows_q LIMIT ${MAX_ROWS + 1}`
    const res = await pool.query(wrapped, params as any[])
    const truncated = res.rows.length > MAX_ROWS
    const rows = truncated ? res.rows.slice(0, MAX_ROWS) : res.rows
    const columns = res.fields?.map((f) => f.name) ?? (rows[0] ? Object.keys(rows[0]) : [])
    return { columns, rows, rowCount: rows.length, truncated }
  } finally {
    await pool.end().catch(() => {})
  }
}

/** Carrega a configuração decifrada de um DataSource pelo id. */
export async function loadDataSource(id: number): Promise<DataSourceConfig> {
  const ds = await prisma.dataSource.findUnique({ where: { id } })
  if (!ds) throw new Error('Fonte de dados não encontrada.')
  if (!ds.isActive) throw new Error('Fonte de dados inativa.')
  return {
    host: ds.host,
    port: ds.port,
    database: ds.database,
    username: ds.username,
    password: decryptSecret(ds.passwordEnc),
    ssl: ds.ssl,
  }
}
