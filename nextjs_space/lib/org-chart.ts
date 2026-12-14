export const ORG_LEVELS = ['DIRETOR', 'GESTOR', 'COORDENADOR', 'COLABORADOR'] as const

export type OrgLevel = (typeof ORG_LEVELS)[number]

export const ORG_LEVEL_LABEL: Record<OrgLevel, string> = {
  DIRETOR: 'Diretor',
  GESTOR: 'Gestor',
  COORDENADOR: 'Coordenador',
  COLABORADOR: 'Colaborador',
}

export const ORG_LEVEL_PLURAL: Record<OrgLevel, string> = {
  DIRETOR: 'Diretoria',
  GESTOR: 'Gestores',
  COORDENADOR: 'Coordenadores',
  COLABORADOR: 'Colaboradores',
}

export const ORG_LEVEL_DESCRIPTION: Record<OrgLevel, string> = {
  DIRETOR: 'Direção executiva da empresa',
  GESTOR: 'Gestão de setor ou área',
  COORDENADOR: 'Coordenação de equipe ou turno',
  COLABORADOR: 'Execução operacional',
}

export function isOrgLevel(value: unknown): value is OrgLevel {
  return typeof value === 'string' && (ORG_LEVELS as readonly string[]).includes(value)
}
