import { prisma } from '@/lib/db'
import { isOrgLevel, type OrgLevel } from '@/lib/org-chart'
import { normalizeModules } from '@/lib/modules'
import { isEmail, LIMITS } from '@/lib/tickets'

export const USERNAME_PATTERN = /^[a-z0-9._-]{3,60}$/

export type UserAccessData = {
  name: string
  jobTitle: string | null
  /** E-mail do cadastro. Ausente quando a requisição não trata dele: o cadastro é mantido. */
  email?: string | null
  /** Ausente quando a requisição não trata do Anydesk: o cadastro é mantido. */
  anydesk?: string | null
  roleId: number
  sectorId: number | null
  coordinationId: number | null
  orgLevel: OrgLevel
  isActive: boolean
  blockedModules: string[]
}

function optionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 'none') return null
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 ? n : null
}

/** Valida os dados de acesso gravados na base do DocFlows. Lança Error com mensagem para a tela. */
export async function parseUserAccess(body: Record<string, unknown>): Promise<UserAccessData> {
  const name = String(body.name ?? '').trim().slice(0, 150)
  if (!name) throw new Error('Informe o nome.')

  const roleId = Number(body.roleId)
  const role = Number.isSafeInteger(roleId) ? await prisma.role.findUnique({ where: { id: roleId } }) : null
  if (!role) throw new Error('Selecione um perfil válido.')

  const sectorId = optionalId(body.sectorId)
  if (sectorId && !(await prisma.sector.findUnique({ where: { id: sectorId } }))) throw new Error('Setor não encontrado.')

  const coordinationId = optionalId(body.coordinationId)
  if (coordinationId) {
    const coordination = await prisma.coordination.findUnique({ where: { id: coordinationId } })
    if (!coordination || coordination.sectorId !== sectorId) throw new Error('A coordenação não pertence ao setor selecionado.')
  }

  const email = String(body.email ?? '').trim().toLowerCase()
  if (email && !isEmail(email)) throw new Error('Confira o e-mail: ele não parece válido.')

  const anydesk = String(body.anydesk ?? '').trim()
  if (anydesk.length > LIMITS.anydesk) throw new Error(`O Anydesk pode ter até ${LIMITS.anydesk} caracteres.`)

  return {
    name,
    jobTitle: String(body.jobTitle ?? '').trim().slice(0, 120) || null,
    ...(body.email !== undefined ? { email: email || null } : {}),
    ...(body.anydesk !== undefined ? { anydesk: anydesk || null } : {}),
    roleId,
    sectorId,
    coordinationId,
    orgLevel: isOrgLevel(body.orgLevel) ? body.orgLevel : 'COLABORADOR',
    isActive: body.isActive !== false,
    blockedModules: normalizeModules(body.blockedModules),
  }
}

/** Impede que o administrador logado perca o próprio acesso por engano. */
export async function assertNotSelfLockout(currentId: number, targetId: number, data: UserAccessData) {
  if (currentId !== targetId) return
  const role = await prisma.role.findUnique({ where: { id: data.roleId } })
  if (role?.name !== 'ADMIN' || !data.isActive) {
    throw new Error('Você não pode remover o próprio perfil de administrador nem se inativar.')
  }
}
