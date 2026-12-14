import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { createPool, assertReadOnlySql } from '@/lib/external-db'
import { decryptSecret } from '@/lib/crypto'

export type ExternalIdentity = {
  externalId: string | null
  name: string | null
  username: string | null
  email: string | null
  role: string | null
  passwordHash: string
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
const EMAIL_KEYS = ['email', 'e_mail', 'mail']
const NAME_KEYS = ['name', 'nome', 'full_name', 'nome_completo']
const ROLE_KEYS = ['role', 'perfil', 'papel']
const ID_KEYS = ['id', 'user_id', 'usuario_id']

/**
 * Autentica o usuário contra as fontes de dados externas marcadas com authEnabled.
 * A consulta configurada recebe o login em $1 e deve retornar a senha em bcrypt.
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
      const row = res.rows?.[0] as Record<string, unknown> | undefined
      if (!row) continue

      const passwordHash = pick(row, HASH_KEYS)
      if (!passwordHash) continue
      // Somente hashes bcrypt são aceitos: nunca comparamos senha em texto puro.
      if (!passwordHash.startsWith('$2')) continue

      const ok = await bcrypt.compare(password, passwordHash)
      if (!ok) continue

      return {
        externalId: pick(row, ID_KEYS),
        name: pick(row, NAME_KEYS),
        username: pick(row, USER_KEYS),
        email: pick(row, EMAIL_KEYS),
        role: pick(row, ROLE_KEYS),
        passwordHash,
      }
    } catch {
      continue
    } finally {
      await pool?.end().catch(() => {})
    }
  }

  return null
}
