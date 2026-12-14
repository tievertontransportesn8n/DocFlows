import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import { prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { authenticateExternal, type ExternalIdentity } from '@/lib/external-auth'

const userInclude = { role: true, sector: true, coordination: true } as const

/**
 * Espelha no DocFlows um usuário validado na tabela do banco externo, para que
 * sessão, RBAC e filtro de setor continuem funcionando normalmente.
 */
async function syncExternalUser(identity: ExternalIdentity, login: string) {
  const username = (identity.username ?? login).toLowerCase().slice(0, 60)
  const email = (identity.email ?? `${username}@externo.local`).toLowerCase().slice(0, 255)
  const roleName = (identity.role ?? '').toUpperCase() === 'ADMIN' ? 'ADMIN' : 'LEITOR'

  const role = await prisma.role.findUnique({ where: { name: roleName } })
  if (!role) return null

  const existing =
    (await prisma.user.findUnique({ where: { username }, include: userInclude })) ??
    (await prisma.user.findUnique({ where: { email }, include: userInclude }))

  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: { name: identity.name ?? existing.name, passwordHash: identity.passwordHash, isActive: true },
      include: userInclude,
    })
  }

  try {
    return await prisma.user.create({
      data: {
        name: identity.name ?? username,
        username,
        email,
        passwordHash: identity.passwordHash,
        roleId: role.id,
        isActive: true,
      },
      include: userInclude,
    })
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
        const rawLogin = (creds?.username ?? creds?.email) as string | undefined
        const password = creds?.password as string | undefined
        if (!rawLogin || !password) return null

        const login = rawLogin.trim()
        if (!login) return null

        // Aceita usuário (preferencial) ou e-mail como identificador de login.
        let user: any =
          (await prisma.user.findUnique({
            where: { username: login.toLowerCase() },
            include: userInclude,
          })) ??
          (await prisma.user.findUnique({
            where: { email: login.toLowerCase() },
            include: userInclude,
          }))

        let isValid = user && user.isActive ? await bcrypt.compare(password, user.passwordHash) : false

        // Fallback: usuários e senhas da tabela do banco externo (authSql da conexão).
        if (!isValid) {
          const external = await authenticateExternal(login, password).catch(() => null)
          if (external) {
            user = await syncExternalUser(external, login)
            isValid = !!user
          }
        }

        if (!user || !isValid) return null

        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })

        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role.name,
          roleLabel: user.role.label,
          roleId: user.roleId,
          sectorId: user.sectorId,
          coordinationId: user.coordinationId,
          sectorName: user.sector?.name ?? null,
          coordinationName: user.coordination?.name ?? null,
          jobTitle: user.jobTitle,
          canViewAll: user.role.canViewAll,
          canCreateDocs: user.role.canCreateDocs,
          canEditDocs: user.role.canEditDocs,
          canPublishDocs: user.role.canPublishDocs,
          canManageUsers: user.role.canManageUsers,
          canManageStructure: user.role.canManageStructure,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }: any) {
      if (user) {
        token.id = user.id
        token.role = user.role
        token.roleLabel = user.roleLabel
        token.roleId = user.roleId
        token.sectorId = user.sectorId
        token.coordinationId = user.coordinationId
        token.sectorName = user.sectorName
        token.coordinationName = user.coordinationName
        token.jobTitle = user.jobTitle
        token.canViewAll = user.canViewAll
        token.canCreateDocs = user.canCreateDocs
        token.canEditDocs = user.canEditDocs
        token.canPublishDocs = user.canPublishDocs
        token.canManageUsers = user.canManageUsers
        token.canManageStructure = user.canManageStructure
      }
      return token
    },
    async session({ session, token }: any) {
      if (session?.user) {
        session.user.id = token.id
        session.user.role = token.role
        session.user.roleLabel = token.roleLabel
        session.user.roleId = token.roleId
        session.user.sectorId = token.sectorId
        session.user.coordinationId = token.coordinationId
        session.user.sectorName = token.sectorName
        session.user.coordinationName = token.coordinationName
        session.user.jobTitle = token.jobTitle
        session.user.canViewAll = token.canViewAll
        session.user.canCreateDocs = token.canCreateDocs
        session.user.canEditDocs = token.canEditDocs
        session.user.canPublishDocs = token.canPublishDocs
        session.user.canManageUsers = token.canManageUsers
        session.user.canManageStructure = token.canManageStructure
      }
      return session
    },
  },
})
