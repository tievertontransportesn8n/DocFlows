'use client'

import { useState } from 'react'
import { Pencil, Search } from 'lucide-react'
import { RoleBadge } from '@/components/admin/role-badge'
import type { LocalUser } from '@/components/admin/user-edit-dialog'
import { SafeDate } from '@/components/safe-format'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

/** Usuários gravados na base do DocFlows. */
export function InternalUsersTable({ users, sourceEmails, onEdit }: {
  users: LocalUser[]
  /** E-mails do banco externo, por usuário: usados enquanto a pessoa não cadastra o dela. */
  sourceEmails: Map<string, string>
  onEdit: (user: LocalUser) => void
}) {
  const emailOf = (u: LocalUser) => u.email || sourceEmails.get(u.username?.toLowerCase() ?? '') || null
  const [search, setSearch] = useState('')
  const term = search.trim().toLowerCase()
  const filtered = users.filter((u) =>
    !term || [u.name, u.username, emailOf(u), u.anydesk, u.jobTitle, u.sector?.name, u.role.label].some((v) => v?.toLowerCase().includes(term)),
  )

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar no DocFlows…" aria-label="Buscar no DocFlows" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              {['Nome', 'Usuário', 'E-mail', 'Anydesk', 'Cargo', 'Perfil', 'Setor', 'Status', 'Último acesso', ''].map((h) => <TableHead key={h} className="whitespace-nowrap">{h}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow><TableCell colSpan={10} className="p-8 text-center text-sm text-muted-foreground">Nenhum usuário encontrado.</TableCell></TableRow>
            )}
            {filtered.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="whitespace-nowrap text-sm">{u.name}</TableCell>
                <TableCell className="text-sm">{u.username ?? '—'}</TableCell>
                <TableCell className="whitespace-nowrap text-sm">{emailOf(u) ?? '—'}{!u.email && emailOf(u) && <span className="text-xs text-muted-foreground"> (banco externo)</span>}</TableCell>
                <TableCell className="whitespace-nowrap text-sm">{u.anydesk ?? '—'}</TableCell>
                <TableCell className="text-sm">{u.jobTitle ?? '—'}</TableCell>
                <TableCell><RoleBadge role={u.role.name} label={u.role.label} /></TableCell>
                <TableCell className="text-sm">{u.sector?.name ?? '—'}</TableCell>
                <TableCell><Badge variant={u.isActive ? 'default' : 'secondary'} className="text-[10px]">{u.isActive ? 'Ativo' : 'Inativo'}</Badge></TableCell>
                <TableCell className="whitespace-nowrap text-sm">{u.lastLoginAt ? <SafeDate date={u.lastLoginAt} options={{ dateStyle: 'short', timeStyle: 'short' }} /> : '—'}</TableCell>
                <TableCell>
                  <Button variant="outline" size="sm" onClick={() => onEdit(u)} aria-label={`Editar ${u.name}`}><Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
