import {
  FolderKanban,
  Scale,
  Workflow,
  BarChart3,
  Server,
  ClipboardList,
  type LucideIcon,
} from 'lucide-react'

export type CategoryInfo = {
  value: string
  label: string
  slug: string
  icon: LucideIcon
  description: string
}

export const CATEGORIES: CategoryInfo[] = [
  { value: 'PROJETOS', label: 'Projetos', slug: 'projetos', icon: FolderKanban, description: 'Documentação de projetos internos' },
  { value: 'REGRAS_DE_NEGOCIO', label: 'Regras de Negócio', slug: 'regras-de-negocio', icon: Scale, description: 'Regras e políticas corporativas' },
  { value: 'AUTOMACOES', label: 'Automações', slug: 'automacoes', icon: Workflow, description: 'Fluxos n8n e integrações' },
  { value: 'POWER_BI', label: 'Power BI', slug: 'power-bi', icon: BarChart3, description: 'Dashboards e relatórios de BI' },
  { value: 'INFRAESTRUTURA', label: 'Infraestrutura', slug: 'infraestrutura', icon: Server, description: 'Servidores, redes e ambientes' },
  { value: 'POPS', label: 'POPs', slug: 'pops', icon: ClipboardList, description: 'Procedimentos Operacionais Padrão' },
]

export function getCategoryBySlug(slug: string): CategoryInfo | undefined {
  return CATEGORIES.find((c) => c.slug === slug)
}

export function getCategoryByValue(value: string): CategoryInfo | undefined {
  return CATEGORIES.find((c) => c.value === value)
}

export const VISIBILITY_LABELS: Record<string, string> = {
  PUBLICA: 'Pública',
  SETOR: 'Setor',
  COORDENACAO: 'Coordenação',
  RESTRITA: 'Restrita',
}

export const STATUS_LABELS: Record<string, string> = {
  RASCUNHO: 'Rascunho',
  PUBLICADO: 'Publicado',
  ARQUIVADO: 'Arquivado',
}

export const STATUS_COLORS: Record<string, string> = {
  RASCUNHO: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  PUBLICADO: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  ARQUIVADO: 'bg-gray-100 text-gray-600 dark:bg-gray-800/30 dark:text-gray-400',
}
