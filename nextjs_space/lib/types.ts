export type UserSession = {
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
