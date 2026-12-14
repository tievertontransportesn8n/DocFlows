'use client'

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const ROLE_COLORS: Record<string, string> = {
  ADMIN: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  EDITOR: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  LEITOR: 'bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-300',
}

export function RoleBadge({ role, label }: { role: string; label?: string }) {
  const labels: Record<string, string> = { ADMIN: 'Administrador', EDITOR: 'Editor', LEITOR: 'Leitor' }
  return (
    <Badge className={cn('text-[11px] font-medium', ROLE_COLORS[role] ?? '')}>
      {label ?? labels[role] ?? role}
    </Badge>
  )
}
