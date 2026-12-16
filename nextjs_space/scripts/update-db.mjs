#!/usr/bin/env node
/**
 * Atualiza o banco do DocFlows antes de iniciar: aplica todos os prisma/*.sql.
 * Os scripts devem ser aditivos e idempotentes (IF NOT EXISTS), pois rodam a cada início.
 * Cada arquivo roda em uma transação: se falhar, nada dele fica pela metade.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import pg from 'pg'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
dotenv.config({ path: join(root, '.env') })
const log = (text) => console.log(`[DocFlows] ${text}`)
const LOCK = 727274

function fail(text) {
  console.error(`[DocFlows] ${text}`)
  process.exit(1)
}

if (!process.env.DATABASE_URL) fail('DATABASE_URL não está configurada no arquivo .env.')
const url = new URL(process.env.DATABASE_URL)
const schema = url.searchParams.get('schema') ?? 'public'
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15000 })
try {
  await client.connect()
} catch (e) {
  fail(`Não foi possível conectar ao banco do DocFlows: ${e.message || e.code}`)
}

let current = ''
try {
  await client.query("SELECT set_config('search_path', $1, false)", [`"${schema.replace(/"/g, '""')}"`])
  // Evita que dois inícios simultâneos atualizem ao mesmo tempo.
  await client.query('SELECT pg_advisory_lock($1)', [LOCK])
  const { rows } = await client.query("SELECT to_regclass('users') IS NOT NULL AS ready")
  if (!rows[0].ready) {
    log('Banco vazio: rode "yarn setup" para criar a estrutura inicial.')
  } else {
    const files = readdirSync(join(root, 'prisma')).filter((f) => f.endsWith('.sql')).sort()
    for (current of files) {
      await client.query('BEGIN')
      await client.query(readFileSync(join(root, 'prisma', current), 'utf8'))
      await client.query('COMMIT')
    }
    log(`Banco atualizado (${files.join(', ')}).`)
  }
} catch (e) {
  await client.query('ROLLBACK').catch(() => {})
  fail(`Falha ao atualizar o banco${current ? ` em prisma/${current}` : ''}: ${e.message}`)
} finally {
  await client.end().catch(() => {})
}
