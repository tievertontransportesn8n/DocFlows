import { createHash, timingSafeEqual } from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { createPool, assertReadOnlySql } from '@/lib/external-db'
import { decryptSecret } from '@/lib/crypto'

export type ExternalIdentity = {
  externalId: string | null
  name: string | null
  username: string | null
  role: string | null
}

/** Busca o primeiro valor presente entre os nomes de coluna aceitos. */
function pick(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key]
    if (value !== null && value !== undefined && String(value).trim() !== '') return String(value)
  }
  return null
}

const HASH_KEYS = ['password_hash', 'senha_hash', 'passwordhash', 'senha', 'password', 'passwd']
const USER_KEYS = ['username', 'usuario', 'login', 'user_name']
const NAME_KEYS = ['name', 'nome', 'full_name', 'nome_completo']
const ROLE_KEYS = ['role', 'perfil', 'papel']
const ID_KEYS = ['id', 'user_id', 'usuario_id']

/**
 * Confere a senha digitada com o hash do banco externo.
 * Aceita bcrypt e MD5 em hexadecimal (formato de `appusu.senhausa`).
 * Qualquer outro formato, inclusive texto puro, é recusado.
 */
export async function verifyExternalPassword(password: string, stored: string): Promise<boolean> {
  const hash = stored.trim()
  if (/^\$2[aby]\$/.test(hash)) return bcrypt.compare(password, hash)
  if (/^[0-9a-f]{32}$/i.test(hash)) {
    const digest = createHash('md5').update(password, 'utf8').digest()
    return timingSafeEqual(digest, Buffer.from(hash, 'hex'))
  }
  return false
}

/**
 * Autentica o usuário contra as fontes de dados externas marcadas com authEnabled.
 * A consulta configurada recebe o login em $1 e deve retornar o hash da senha.
 */
export async function authenticateExternal(login: string, password: string): Promise<ExternalIdentity | null> {
  const sources = await prisma.dataSource.findMany({
    where: { authEnabled: true, isActive: true, authSql: { not: null } },
    orderBy: { id: 'asc' },
  })

  for (const ds of sources) {
    const sql = (ds.authSql ?? '').trim()
    if (!sql) continue

    let pool: ReturnType<typeof createPool> | null = null
    try {
      assertReadOnlySql(sql)
      pool = createPool({
        host: ds.host,
        port: ds.port,
        database: ds.database,
        username: ds.username,
        password: decryptSecret(ds.passwordEnc),
        ssl: ds.ssl,
      })
      const res = await pool.query(sql, [login])
      // O ERP pode ter o mesmo login em grafias diferentes: vale a linha cuja senha confere.
      for (const row of res.rows as Record<string, unknown>[]) {
        const stored = pick(row, HASH_KEYS)
        if (!stored || !(await verifyExternalPassword(password, stored))) continue
        return {
          externalId: pick(row, ID_KEYS),
          name: pick(row, NAME_KEYS),
          username: pick(row, USER_KEYS),
          role: pick(row, ROLE_KEYS),
        }
      }
    } catch (e: any) {
      console.error(`EXTERNAL_AUTH fonte ${ds.id}:`, e?.message)
      continue
    } finally {
      await pool?.end().catch(() => {})
    }
  }

  return null
}
