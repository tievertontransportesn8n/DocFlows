import { CATEGORIES } from '@/lib/constants'

/**
 * Módulos liberáveis por usuário. Em `users.blocked_modules` ficam só os
 * BLOQUEADOS: lista vazia = acesso a tudo que o perfil e o setor permitem.
 */
export type ModuleInfo = { key: string; label: string; group: string }

export const docModule = (category: string) => `DOCS:${category}`

export const MODULES: ModuleInfo[] = [
  { key: 'ORGANOGRAMA', label: 'Organograma', group: 'Empresa' },
  { key: 'CHAMADOS', label: 'Chamados', group: 'Empresa' },
  { key: 'PAGAMENTOS', label: 'Pagamentos', group: 'Empresa' },
  { key: 'RELATORIOS', label: 'Relatórios', group: 'Empresa' },
  { key: 'LEMBRETES', label: 'Lembretes', group: 'Ferramentas' },
  { key: 'KANBAN', label: 'Kanban', group: 'Ferramentas' },
  { key: 'EVA_IA', label: 'EVA IA', group: 'Ferramentas' },
  ...CATEGORIES.map((c) => ({ key: docModule(c.value), label: c.label, group: 'Documentação' })),
]

const MODULE_KEYS = new Set(MODULES.map((m) => m.key))

type ModuleUser = { role?: string | null; blockedModules?: string[] | null } | null | undefined

/** ADMIN acessa tudo; os demais perdem apenas os módulos bloqueados. */
export function canUseModule(user: ModuleUser, key: string): boolean {
  if (!user) return false
  if (user.role === 'ADMIN') return true
  return !(user.blockedModules ?? []).includes(key)
}

/** Mantém somente chaves conhecidas, sem repetição. */
export function normalizeModules(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.map(String))].filter((k) => MODULE_KEYS.has(k))
}
