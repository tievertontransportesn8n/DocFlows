import { Client } from 'pg'
import mysql from 'mysql2/promise'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { DB_TYPES, isDbType, type DbType } from '@/lib/db-types'

export type DataSourceConfig = {
  type: DbType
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

/** Conexão com o banco externo, sempre dentro de uma transação somente leitura. */
export type ExternalConnection = {
  /** Parâmetros no formato $1, $2… em qualquer tipo de banco. */
  query(sql: string, params?: unknown[]): Promise<{ columns: string[]; rows: Record<string, any>[] }>
  close(): Promise<void>
}

const CONNECT_TIMEOUT_MS = 8000
const STATEMENT_TIMEOUT_MS = 15000

/** Cita um identificador já validado conforme o banco. */
export const quoteIdentifier = (type: DbType, name: string) => (type === 'mysql' ? `\`${name}\`` : `"${name}"`)

async function openPostgres(cfg: DataSourceConfig, timeoutMs: number): Promise<ExternalConnection> {
  const client = new Client({
    host: cfg.host, port: cfg.port, database: cfg.database, user: cfg.username, password: cfg.password,
    ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    statement_timeout: timeoutMs,
    query_timeout: timeoutMs,
  })
  // Sem este ouvinte, uma queda de conexão derrubaria o processo do servidor.
  client.on('error', (e) => console.error('EXTERNAL_DB', e.message))
  try {
    await client.connect()
    await client.query('BEGIN READ ONLY')
  } catch (e) {
    await client.end().catch(() => {})
    throw e
  }
  return {
    async query(sql, params = []) {
      const res = await client.query(sql, params)
      return { columns: res.fields.map((f) => f.name), rows: res.rows }
    },
    close: () => client.end().catch(() => {}),
  }
}

/** Converte $1, $2… em marcadores ? do MySQL, repetindo o valor quando necessário. */
function toMysqlParams(sql: string, params: unknown[]): { sql: string; values: any[] } {
  if (!params.length) return { sql, values: [] }
  const values: any[] = []
  const text = sql.replace(/\$(\d+)/g, (_, n) => {
    values.push(params[Number(n) - 1] ?? null)
    return '?'
  })
  return { sql: text, values }
}

async function openMysql(cfg: DataSourceConfig, timeoutMs: number = STATEMENT_TIMEOUT_MS): Promise<ExternalConnection> {
  const conn = await mysql.createConnection({
    host: cfg.host, port: cfg.port, database: cfg.database || undefined, user: cfg.username, password: cfg.password,
    ssl: cfg.ssl ? { rejectUnauthorized: false } : undefined,
    connectTimeout: CONNECT_TIMEOUT_MS,
    charset: 'utf8mb4',
    dateStrings: true,
    multipleStatements: false,
  })
  conn.on('error', (e: Error) => console.error('EXTERNAL_DB', e.message))
  try {
    await conn.query('START TRANSACTION READ ONLY')
  } catch (e) {
    conn.destroy()
    throw e
  }
  return {
    async query(sql, params = []) {
      const q = toMysqlParams(sql, params)
      // execute envia os valores separados do SQL (prepared statement).
      const [rows, fields] = await (q.values.length
        ? conn.execute({ sql: q.sql, timeout: timeoutMs }, q.values)
        : conn.query({ sql: q.sql, timeout: timeoutMs }))
      return { columns: (fields ?? []).map((f) => f.name), rows: rows as Record<string, any>[] }
    },
    // destroy encerra na hora, mesmo que uma consulta tenha estourado o tempo.
    close: async () => conn.destroy(),
  }
}

/** O tempo limite de cada consulta é de 15 s, salvo quando quem chama (ex.: relatórios) pede mais. */
export function openReadOnly(cfg: DataSourceConfig, timeoutMs: number = STATEMENT_TIMEOUT_MS): Promise<ExternalConnection> {
  return cfg.type === 'mysql' ? openMysql(cfg, timeoutMs) : openPostgres(cfg, timeoutMs)
}

const LIST_DATABASES: Record<DbType, string> = {
  postgresql: 'SELECT datname AS name FROM pg_database WHERE NOT datistemplate AND datallowconn AND datname <> current_database() ORDER BY datname',
  mysql: "SELECT schema_name AS name FROM information_schema.schemata WHERE schema_name NOT IN ('mysql','information_schema','performance_schema','sys') AND schema_name <> COALESCE(database(), '') ORDER BY schema_name",
}
const COUNT_TABLES: Record<DbType, string> = {
  postgresql: "SELECT count(*) AS total FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog', 'information_schema')",
  mysql: 'SELECT count(*) AS total FROM information_schema.tables WHERE table_schema = database()',
}

async function otherDatabases(conn: ExternalConnection, type: DbType): Promise<string> {
  const names = (await conn.query(LIST_DATABASES[type])).rows.map((r) => r.name).join(', ')
  return names ? ` Databases disponíveis no servidor: ${names}.` : ''
}

/** Mensagem para falhas de conexão, com a causa provável quando dá para saber. */
async function connectionErrorMessage(err: any, cfg: DataSourceConfig): Promise<string> {
  const message = String(err?.message || err?.code || 'Falha ao conectar.').slice(0, 300)
  // Database inexistente no MySQL/MariaDB: conecta sem ele e lista os que existem.
  if (cfg.type === 'mysql' && err?.code === 'ER_BAD_DB_ERROR') {
    let conn: ExternalConnection | null = null
    try {
      conn = await openMysql({ ...cfg, database: '' })
      return `O database "${cfg.database}" não existe neste servidor.${await otherDatabases(conn, 'mysql')}`
    } catch {
      return `O database "${cfg.database}" não existe neste servidor.`
    } finally {
      await conn?.close()
    }
  }
  const standard = Object.entries(DB_TYPES).find(([, t]) => t.port === cfg.port)
  if (standard && standard[0] !== cfg.type) {
    return `${message}. A porta ${cfg.port} é o padrão de ${standard[1].label}, mas a conexão está como ${DB_TYPES[cfg.type].label}. Confira o tipo de banco.`
  }
  return message
}

/**
 * Testa a conexão com um banco externo. Conectar não basta: um database sem
 * tabelas acessíveis (ex.: o `postgres` administrativo) é reportado como falha,
 * com a lista dos databases do servidor.
 */
export async function testConnection(cfg: DataSourceConfig): Promise<{ ok: boolean; message: string; version?: string }> {
  let conn: ExternalConnection | null = null
  try {
    conn = await openReadOnly(cfg)
    const version = String((await conn.query('SELECT version() AS version')).rows[0]?.version ?? '')
    const total = Number((await conn.query(COUNT_TABLES[cfg.type])).rows[0]?.total ?? 0)
    if (total === 0) {
      return {
        ok: false,
        message: `O servidor respondeu, mas o database "${cfg.database}" não tem tabelas acessíveis para este usuário.${await otherDatabases(conn, cfg.type)}`,
        version,
      }
    }
    return { ok: true, message: `Conexão estabelecida com sucesso. Database "${cfg.database}" com ${total} tabela(s) acessível(is).`, version }
  } catch (err: any) {
    return { ok: false, message: await connectionErrorMessage(err, cfg) }
  } finally {
    await conn?.close()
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
  // Leitura/escrita de arquivos e comentários executáveis do MySQL/MariaDB.
  const mysqlUnsafe = /\b(OUTFILE|DUMPFILE|LOAD_FILE)\b|\/\*M?!/i
  if (forbidden.test(trimmed) || mysqlUnsafe.test(trimmed)) {
    throw new Error('A consulta contém um comando não permitido. Use apenas leitura.')
  }
  return trimmed
}

/** Traduz erros comuns de consulta, indicando em qual database ela foi executada. */
export function describeQueryError(err: any, cfg: DataSourceConfig): Error {
  const message = String(err?.message || 'Falha ao consultar o banco.')
  if (err?.code === '42P01' || err?.code === 'ER_NO_SUCH_TABLE') {
    return new Error(`Tabela não encontrada no database "${cfg.database}" (${message}). Confira o campo Database em Administração → Integração ou informe o schema na consulta (schema.tabela).`)
  }
  if (err?.code === '42501' || err?.code === 'ER_TABLEACCESS_DENIED_ERROR') {
    return new Error(`O usuário "${cfg.username}" não tem permissão de leitura no database "${cfg.database}" (${message}).`)
  }
  return err instanceof Error ? err : new Error(message)
}

type StoredDataSource = { type: string; host: string; port: number; database: string; username: string; passwordEnc: string; ssl: boolean }

/** Converte o registro salvo em configuração de conexão, decifrando a senha. */
export function toConfig(ds: StoredDataSource): DataSourceConfig {
  return {
    type: isDbType(ds.type) ? ds.type : 'postgresql',
    host: ds.host,
    port: ds.port,
    database: ds.database,
    username: ds.username,
    password: decryptSecret(ds.passwordEnc),
    ssl: ds.ssl,
  }
}

/** Carrega a configuração decifrada de um DataSource pelo id. */
export async function loadDataSource(id: number): Promise<DataSourceConfig> {
  const ds = await prisma.dataSource.findUnique({ where: { id } })
  if (!ds) throw new Error('Fonte de dados não encontrada.')
  if (!ds.isActive) throw new Error('Fonte de dados inativa.')
  return toConfig(ds)
}
