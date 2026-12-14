'use client'

import { Topbar } from '@/components/layout/topbar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { FadeIn } from '@/components/ui/animate'
import { Shield, Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type Role = {
  id: number; name: string; label: string; description: string | null
  canViewAll: boolean; canCreateDocs: boolean; canEditDocs: boolean; canPublishDocs: boolean
  canManageUsers: boolean; canManageStructure: boolean
}

const PERMISSIONS = [
  { key: 'canViewAll', label: 'Ver todos os documentos' },
  { key: 'canCreateDocs', label: 'Criar documentos' },
  { key: 'canEditDocs', label: 'Editar documentos' },
  { key: 'canPublishDocs', label: 'Publicar documentos' },
  { key: 'canManageUsers', label: 'Gerenciar usuários' },
  { key: 'canManageStructure', label: 'Gerenciar setores/coordenações' },
]

export function PermissionsView({ roles }: { roles: Role[] }) {
  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" /> Perfis e Permissões
          </h1>
          <p className="text-muted-foreground text-sm">Matriz de permissões por perfil de acesso.</p>
        </FadeIn>
        <FadeIn>
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b">
                    <th className="text-left p-4 text-sm font-medium text-muted-foreground">Permissão</th>
                    {(roles ?? []).map((r: Role) => (
                      <th key={r.id} className="p-4 text-center">
                        <Badge className={cn(
                          'text-xs',
                          r.name === 'ADMIN' ? 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' :
                          r.name === 'EDITOR' ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' :
                          'bg-gray-100 text-gray-700 dark:bg-gray-800/30 dark:text-gray-300'
                        )}>{r.label}</Badge>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PERMISSIONS.map((perm) => (
                    <tr key={perm.key} className="border-b last:border-0">
                      <td className="p-4 text-sm">{perm.label}</td>
                      {(roles ?? []).map((r: Role) => (
                        <td key={r.id} className="p-4 text-center">
                          {(r as any)[perm.key] ? (
                            <Check className="h-5 w-5 text-green-500 mx-auto" />
                          ) : (
                            <X className="h-5 w-5 text-muted-foreground/30 mx-auto" />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </FadeIn>
      </div>
    </div>
  )
}
