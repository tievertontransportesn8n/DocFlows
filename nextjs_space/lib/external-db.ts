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

/**
 * Testa a conexão com um banco externo. Conectar não basta: um database sem
 * tabelas acessíveis (ex.: o `postgres` administrativo) é reportado como falha,
 * com a lista dos databases do servidor.
 */
export async function testConnection(cfg: DataSourceConfig): Promise<{ ok: boolean; message: string; version?: string }> {
  const pool = createPool(cfg)
  try {
    const res = await pool.query('SELECT version() AS version')
    const version = String(res.rows[0]?.version ?? '')
    const tables = await pool.query(
      "SELECT count(*)::int AS total FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')",
    )
    const total = Number(tables.rows[0]?.total ?? 0)
    if (total === 0) {
      const dbs = await pool.query(
        'SELECT datname FROM pg_database WHERE NOT datistemplate AND datallowconn AND datname <> current_database() ORDER BY datname',
      )
      const others = dbs.rows.map((r) => r.datname).join(', ')
      return {
        ok: false,
        message: `O servidor respondeu, mas o database "${cfg.database}" não tem tabelas acessíveis para este usuário.${others ? ` Outros databases no servidor: ${others}.` : ''}`,
        version,
      }
    }
    return { ok: true, message: `Conexão estabelecida com sucesso. Database "${cfg.database}" com ${total} tabela(s) acessível(is).`, version }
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

/** Traduz erros comuns de consulta, indicando em qual database ela foi executada. */
export function describeQueryError(err: any, cfg: DataSourceConfig): Error {
  const message = String(err?.message || 'Falha ao consultar o banco.')
  if (err?.code === '42P01') {
    return new Error(`Tabela não encontrada no database "${cfg.database}" (${message}). Confira o campo Database em Administração → Integração ou informe o schema na consulta (schema.tabela).`)
  }
  if (err?.code === '42501') {
    return new Error(`O usuário "${cfg.username}" não tem permissão de leitura no database "${cfg.database}" (${message}).`)
  }
  return err instanceof Error ? err : new Error(message)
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
