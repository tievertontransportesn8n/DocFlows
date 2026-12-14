import { auth } from '@/auth'

export type SessionUser = {
  id: string
  name?: string | null
  email?: string | null
  role: string
  roleLabel: string
  roleId: number
  sectorId: number | null
  coordinationId: number | null
  sectorName: string | null
  coordinationName: string | null
  jobTitle: string | null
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

export function canViewDocument(
  user: SessionUser | null,
  doc: { visibility: string; sectorId?: number | null; coordinationId?: number | null; authorId: number; status: string }
): boolean {
  if (!user) return false
  if (user.canViewAll) return true
  if (String(doc.authorId) === user.id) return true
  if (doc.status !== 'PUBLICADO') return String(doc.authorId) === user.id
  if (doc.visibility === 'PUBLICA') return true
  if (doc.visibility === 'SETOR' && doc.sectorId && user.sectorId === doc.sectorId) return true
  if (doc.visibility === 'COORDENACAO' && doc.coordinationId && user.coordinationId === doc.coordinationId) return true
  return false
}

export function canEditDocument(
  user: SessionUser | null,
  doc: { authorId: number; sectorId?: number | null; coordinationId?: number | null }
): boolean {
  if (!user) return false
  if (user.role === 'ADMIN') return true
  if (!user.canEditDocs) return false
  if (String(doc.authorId) === user.id) return true
  if (user.sectorId && doc.sectorId === user.sectorId) return true
  if (user.coordinationId && doc.coordinationId === user.coordinationId) return true
  return false
}
