import type { Prisma } from '@prisma/client'
import { listChanges } from '@/lib/audit'
import { MODULES } from '@/lib/modules'
import { ORG_LEVEL_LABEL } from '@/lib/org-chart'

/** Relações necessárias para descrever um usuário nos logs. */
export const userAuditInclude = { role: true, sector: true, coordination: true } satisfies Prisma.UserInclude

type AuditedUser = Prisma.UserGetPayload<{ include: typeof userAuditInclude }>

const moduleNames = (keys: string[]) => MODULES.filter((m) => keys.includes(m.key)).map((m) => m.label).join(', ')

export const userChanges = (before: AuditedUser, after: AuditedUser) =>
  listChanges([
    ['Nome', before.name, after.name],
    ['Usuário', before.username, after.username],
    ['E-mail', before.email, after.email],
    ['Cargo', before.jobTitle, after.jobTitle],
    ['Anydesk', before.anydesk, after.anydesk],
    ['Perfil', before.role.label, after.role.label],
    ['Setor', before.sector?.name, after.sector?.name],
    ['Coordenação', before.coordination?.name, after.coordination?.name],
    ['Nível', ORG_LEVEL_LABEL[before.orgLevel], ORG_LEVEL_LABEL[after.orgLevel]],
    ['Ativo', before.isActive, after.isActive],
    ['Módulos bloqueados', moduleNames(before.blockedModules), moduleNames(after.blockedModules)],
  ])

export const userSummary = (user: Pick<AuditedUser, 'role' | 'sector' | 'blockedModules'>) =>
  [
    `Perfil: ${user.role.label}`,
    user.sector && `Setor: ${user.sector.name}`,
    user.blockedModules.length > 0 && `Módulos bloqueados: ${moduleNames(user.blockedModules)}`,
  ].filter(Boolean).join('; ')
