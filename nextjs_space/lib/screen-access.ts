import { auth } from '@/auth'

export type CurrentUser = {
  id: number
  name: string
  role: string
  sectorId: number | null
  sectorName: string | null
  isAdmin: boolean
}

/** Usuário da sessão atual, já normalizado para as regras de acesso. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth()
  const u = session?.user as any
  if (!u?.id) return null
  return {
    id: Number(u.id),
    name: u.name ?? '',
    role: u.role ?? 'LEITOR',
    sectorId: u.sectorId ?? null,
    sectorName: u.sectorName ?? null,
    isAdmin: u.role === 'ADMIN',
  }
}

/**
 * Regra central: ADMIN acessa tudo; qualquer outro perfil é somente leitura
 * e restrito ao próprio setor.
 */
export function canAccessScreen(
  user: CurrentUser | null,
  screen: { sectorId: number | null }
): boolean {
  if (!user) return false
  if (user.isAdmin) return true
  if (screen.sectorId === null) return true
  return user.sectorId !== null && user.sectorId === screen.sectorId
}

export function canEditFields(user: CurrentUser | null): boolean {
  return !!user?.isAdmin
}

export { audit } from '@/lib/audit'
