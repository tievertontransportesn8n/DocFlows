import { randomUUID } from 'crypto'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { loadDataSource } from '@/lib/external-db'
import { queryUsers } from '@/lib/users-mapping'
import { ensureUsersDirectory } from '@/lib/users-directory'

export type Person = { username: string; name: string; email: string | null }

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())

/** Usuários do DocFlows somados aos da origem externa, sem repetir o login. */
export async function listPeople(): Promise<{ people: Person[]; warning: string | null }> {
  const people = new Map<string, Person>()
  let warning: string | null = null
  try {
    const screen = await ensureUsersDirectory()
    const { rows } = await queryUsers(await loadDataSource(screen.dataSourceId), screen.baseSql, screen.fields)
    for (const r of rows) {
      const username = text(r.usuario ?? r.username ?? r.login).toLowerCase()
      if (username) people.set(username, { username, name: text(r.nome ?? r.name) || username, email: text(r.email).toLowerCase() || null })
    }
  } catch (e: any) {
    console.error('PEOPLE_DIRECTORY', e?.message)
    warning = 'O banco externo de usuários não respondeu. Aparecem só os usuários já cadastrados no DocFlows.'
  }
  const local = await prisma.user.findMany({ where: { username: { not: null } }, select: { username: true, name: true } })
  for (const u of local) people.set(u.username!, { username: u.username!, name: u.name, email: people.get(u.username!)?.email ?? null })
  return { people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), warning }
}

/**
 * Devolve o usuário do DocFlows para o login informado. Quem só existe na origem
 * externa é carregado aqui, como no primeiro login: a senha continua na origem.
 */
export async function ensureLocalUser(rawUsername: string, adminId: number) {
  const username = rawUsername.trim().toLowerCase()
  const existing = await prisma.user.findUnique({ where: { username }, select: { id: true, name: true } })
  if (existing) return existing

  const person = (await listPeople()).people.find((p) => p.username === username)
  if (!person || username.length > 60) throw new Error('Usuário não encontrado.')
  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'LEITOR' } })
  const created = await prisma.user.create({
    data: { name: person.name.slice(0, 150), username, passwordHash: await bcrypt.hash(randomUUID(), 10), roleId: role.id },
    select: { id: true, name: true },
  })
  await audit(adminId, 'CREATE_USER', 'user', created.id, {
    name: created.name,
    details: 'Carregado do banco externo ao vincular chamados antigos',
  })
  return created
}
