import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { prisma } from '@/lib/db'
import { randomUUID } from 'crypto'
import bcrypt from 'bcryptjs'
import { authenticateExternal, type ExternalIdentity } from '@/lib/external-auth'
import { audit } from '@/lib/audit'
import { endSession, startSession } from '@/lib/user-sessions'

const userInclude = { role: true, sector: true, coordination: true } as const

/** Dados de acesso levados para a sessão. */
function accessClaims(user: any) {
  return {
    name: user.name,
    role: user.role.name,
    roleLabel: user.role.label,
    roleId: user.roleId,
    sectorId: user.sectorId,
    coordinationId: user.coordinationId,
    sectorName: user.sector?.name ?? null,
    coordinationName: user.coordination?.name ?? null,
    jobTitle: user.jobTitle,
    blockedModules: user.blockedModules,
    canViewAll: user.role.canViewAll,
    canCreateDocs: user.role.canCreateDocs,
    canEditDocs: user.role.canEditDocs,
    canPublishDocs: user.role.canPublishDocs,
    canManageUsers: user.role.canManageUsers,
    canManageStructure: user.role.canManageStructure,
  }
}

/**
 * Espelha no DocFlows um usuário validado na tabela do banco externo, para que
 * sessão, RBAC e filtro de setor continuem funcionando normalmente.
 * A senha externa nunca é copiada; quem foi desativado no DocFlows continua bloqueado.
 */
async function syncExternalUser(identity: ExternalIdentity, login: string) {
  const username = (identity.username ?? login).trim().toLowerCase().slice(0, 60)
  const roleName = (identity.role ?? '').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'LEITOR'

  const role = await prisma.role.findUnique({ where: { name: roleName } })
  if (!role) return null

  const existing = await prisma.user.findUnique({ where: { username }, include: userInclude })

  if (existing) {
    // Cadastro já carregado: o que foi editado no DocFlows prevalece sobre a origem.
    return existing.isActive ? existing : null
  }

  try {
    const created = await prisma.user.create({
      data: {
        name: identity.name ?? username,
        username,
        passwordHash: await bcrypt.hash(randomUUID(), 10),
        roleId: role.id,
        isActive: true,
      },
      include: userInclude,
    })
    await audit(created.id, 'CREATE_USER', 'user', created.id, {
      name: created.name,
      details: 'Criado automaticamente no primeiro login pelo banco externo',
    })
    return created
  } catch {
    return null
  }
}

/**
 * Em HTTPS (preview/deploy) usamos SameSite=None + Secure para funcionar dentro
 * de iframe. Em HTTP (VM local em http://IP:porta) cookies Secure são rejeitados
 * pelo navegador, então caímos para SameSite=Lax sem Secure.
 */
const isHttps = (process.env.NEXTAUTH_URL ?? '').startsWith('https://')

const cookieOptions = isHttps
  ? { httpOnly: true, sameSite: 'none' as const, path: '/', secure: true }
  : { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: false }

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  session: { strategy: 'jwt' },
  useSecureCookies: isHttps,
  cookies: {
    sessionToken: { name: 'next-auth.session-token', options: cookieOptions },
    callbackUrl: { name: 'next-auth.callback-url', options: cookieOptions },
    csrfToken: { name: 'next-auth.csrf-token', options: cookieOptions },
  },
  pages: {
    signIn: '/login',
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        username: { label: 'Usuário', type: 'text' },
        password: { label: 'Senha', type: 'password' },
      },
      async authorize(credentials) {
        const creds = credentials as Record<string, unknown> | undefined
        const rawLogin = creds?.username as string | undefined
        const password = creds?.password as string | undefined
        if (!rawLogin || !password) return null

        const login = rawLogin.trim()
        if (!login) return null

        // O usuário é o único identificador de login.
        let user: any = await prisma.user.findUnique({
          where: { username: login.toLowerCase() },
          include: userInclude,
        })

        const localUser = user
        let isValid = user && user.isActive ? await bcrypt.compare(password, user.passwordHash) : false

        // Fallback: usuários e senhas da tabela do banco externo (authSql da conexão).
        if (!isValid) {
          const external = await authenticateExternal(login, password).catch(() => null)
          if (external) {
            user = await syncExternalUser(external, login)
            isValid = !!user
          }
        }

        if (!user || !isValid) {
          const reason = !localUser ? 'Usuário não encontrado' : !localUser.isActive ? 'Usuário inativo' : 'Senha incorreta'
          await audit(localUser?.id ?? null, 'LOGIN_FAILED', 'session', null, {
            name: localUser ? undefined : login.slice(0, 60),
            details: reason,
          })
          return null
        }

        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
        const loginId = await startSession(user.id)

        return { id: String(user.id), loginId, ...accessClaims(user) }
      },
    }),
  ],
  events: {
    async signOut(message: any) {
      const userId = Number(message?.token?.id)
      if (userId) await endSession(userId, message.token.loginId)
    },
  },
  callbacks: {
    async jwt({ token, user }: any) {
      if (user) {
        token.id = user.id
        token.loginId = user.loginId
      }
      // Relê o cadastro a cada uso: mudanças de perfil, setor, módulos ou
      // inativação valem na hora, sem esperar um novo login.
      const id = Number(token.id)
      if (!Number.isSafeInteger(id)) return null
      const current = await prisma.user.findUnique({ where: { id }, include: userInclude })
      if (!current?.isActive) return null
      return { ...token, ...accessClaims(current) }
    },
    async session({ session, token }: any) {
      if (session?.user) {
        const { name, role, roleLabel, roleId, sectorId, coordinationId, sectorName, coordinationName, jobTitle, blockedModules,
          canViewAll, canCreateDocs, canEditDocs, canPublishDocs, canManageUsers, canManageStructure } = token
        Object.assign(session.user, { id: token.id, loginId: token.loginId, name, role, roleLabel, roleId, sectorId, coordinationId, sectorName, coordinationName, jobTitle, blockedModules,
          canViewAll, canCreateDocs, canEditDocs, canPublishDocs, canManageUsers, canManageStructure })
      }
      return session
    },
  },
})
