'use client'

import { useSession } from 'next-auth/react'
import { logout } from '@/lib/logout'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'

export function UserMenu({ collapsed = false }: { collapsed?: boolean }) {
  const { data: session } = useSession()
  const user = session?.user as any
  const name = user?.name ?? 'Usuário'
  const initials = name?.split(' ')?.map((w: string) => w?.[0])?.join('')?.slice(0, 2)?.toUpperCase() ?? 'U'
  const roleLabel = user?.roleLabel ?? 'Leitor'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn('flex items-center gap-3 w-full rounded-md p-2 hover:bg-sidebar-ink/10 transition-colors', collapsed && 'justify-center')}>
        <Avatar className="h-8 w-8 shrink-0">
          <AvatarFallback className="bg-primary/20 text-sidebar-ink text-xs font-semibold">{initials}</AvatarFallback>
        </Avatar>
        {!collapsed && (
          <div className="flex-1 text-left min-w-0">
            <p className="text-sm font-medium truncate" style={{ color: 'hsl(var(--sidebar-fg))' }}>{name}</p>
            <p className="text-[11px]" style={{ color: 'hsl(var(--sidebar-fg) / var(--sidebar-muted))' }}>{roleLabel}</p>
          </div>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem onClick={() => logout()} className="text-destructive">
          <LogOut className="mr-2 h-4 w-4" /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
