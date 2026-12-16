import type { Prisma } from '@prisma/client'
import { auth } from '@/auth'
import { CATEGORIES } from '@/lib/constants'
import { canUseModule, docModule } from '@/lib/modules'

export type SessionUser = {
  id: string
  name?: string | null
  role: string
  roleLabel: string
  roleId: number
  sectorId: number | null
  coordinationId: number | null
  sectorName: string | null
  coordinationName: string | null
  jobTitle: string | null
  blockedModules: string[]
  canViewAll: boolean
  canCreateDocs: boolean
  canEditDocs: boolean
  canPublishDocs: boolean
  canManageUsers: boolean
  canManageStructure: boolean
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth()
  if (!session?.user) return null
  return session.user as unknown as SessionUser
}

export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === 'ADMIN'
}

/** Filtro Prisma equivalente a canViewDocument, para listas, busca e contadores. */
export function visibleDocsWhere(user: SessionUser): Prisma.DocumentWhereInput {
  if (user.role === 'ADMIN') return {}
  const allowed = CATEGORIES.filter((c) => canUseModule(user, docModule(c.value))).map((c) => c.value as any)
  return {
    category: { in: allowed },
    OR: [
      { authorId: Number(user.id) },
      { status: 'PUBLICADO', visibility: 'PUBLICA' },
      ...(user.sectorId ? [{ status: 'PUBLICADO' as const, visibility: 'SETOR' as const, sectorId: user.sectorId }] : []),
      ...(user.coordinationId ? [{ status: 'PUBLICADO' as const, visibility: 'COORDENACAO' as const, coordinationId: user.coordinationId }] : []),
    ],
  }
}

export function canViewDocument(
  user: SessionUser | null,
  doc: { category: string; visibility: string; sectorId?: number | null; coordinationId?: number | null; authorId: number; status: string }
): boolean {
  if (!user) return false
  if (user.role === 'ADMIN') return true
  if (!canUseModule(user, docModule(doc.category))) return false
  if (String(doc.authorId) === user.id) return true
  if (doc.status !== 'PUBLICADO') return String(doc.authorId) === user.id
  if (doc.visibility === 'PUBLICA') return true
  if (doc.visibility === 'SETOR' && doc.sectorId && user.sectorId === doc.sectorId) return true
  if (doc.visibility === 'COORDENACAO' && doc.coordinationId && user.coordinationId === doc.coordinationId) return true
  return false
}

export function canEditDocument(
  user: SessionUser | null,
  doc: { category: string; authorId: number; sectorId?: number | null; coordinationId?: number | null }
): boolean {
  if (!user) return false
  if (user.role === 'ADMIN') return true
  if (!user.canEditDocs || !canUseModule(user, docModule(doc.category))) return false
  if (String(doc.authorId) === user.id) return true
  if (user.sectorId && doc.sectorId === user.sectorId) return true
  if (user.coordinationId && doc.coordinationId === user.coordinationId) return true
  return false
}
