'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { MODULES } from '@/lib/modules'
import { ORG_LEVELS, ORG_LEVEL_LABEL } from '@/lib/org-chart'
import { LIMITS } from '@/lib/tickets'
import { toast } from 'sonner'

export type LocalUser = {
  id: number
  name: string
  username: string | null
  email: string | null
  anydesk: string | null
  jobTitle: string | null
  orgLevel: string
  isActive: boolean
  blockedModules: string[]
  lastLoginAt: string | null
  role: { id: number; name: string; label: string }
  sector: { id: number; name: string } | null
  coordination: { id: number; name: string } | null
}
export type RoleOption = { id: number; name: string; label: string }
export type SectorOption = { id: number; name: string }
export type CoordOption = { id: number; name: string; sectorId: number }

/** external: linha do banco integrado; internal: usuário do DocFlows; create: novo usuário interno. */
export type EditTarget =
  | { mode: 'external'; username: string; name: string; local: LocalUser | null }
  | { mode: 'internal'; local: LocalUser }
  | { mode: 'create' }

const GROUPS = [...new Set(MODULES.map((m) => m.group))]

/** Monte com `key` por usuário: o formulário é inicializado a partir de `target`. */
export function UserEditDialog({ target, roles, sectors, coords, onClose, onSaved }: {
  target: EditTarget
  roles: RoleOption[]
  sectors: SectorOption[]
  coords: CoordOption[]
  onClose: () => void
  onSaved: () => Promise<void> | void
}) {
  const local = target.mode === 'create' ? null : target.local
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: local?.name ?? (target.mode === 'external' ? target.name : ''),
    username: target.mode === 'external' ? target.username : local?.username ?? '',
    password: '',
    email: local?.email ?? '',
    jobTitle: local?.jobTitle ?? '',
    anydesk: local?.anydesk ?? '',
    roleId: String(local?.role.id ?? roles.find((r) => r.name === 'LEITOR')?.id ?? ''),
    sectorId: local?.sector ? String(local.sector.id) : 'none',
    coordinationId: local?.coordination ? String(local.coordination.id) : 'none',
    orgLevel: local?.orgLevel ?? 'COLABORADOR',
    isActive: local?.isActive ?? true,
    blockedModules: local?.blockedModules ?? [],
  })
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))
  const isAdminRole = roles.find((r) => String(r.id) === form.roleId)?.name === 'ADMIN'
  const sectorCoords = coords.filter((c) => String(c.sectorId) === form.sectorId)

  function toggleModule(key: string, allowed: boolean) {
    set({ blockedModules: allowed ? form.blockedModules.filter((k) => k !== key) : [...form.blockedModules, key] })
  }

  async function save() {
    setSaving(true)
    try {
      const [url, method] =
        target.mode === 'external' ? ['/api/admin/users-directory/permissions', 'PUT']
        : target.mode === 'internal' ? [`/api/users/${target.local.id}`, 'PUT']
        : ['/api/users', 'POST']
      const { password, ...rest } = form
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target.mode === 'external' ? rest : { ...rest, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data?.error || 'Não foi possível salvar o usuário.')
        return
      }
      toast.success(target.mode === 'create' ? 'Usuário criado' : 'Usuário atualizado')
      await onSaved()
      onClose()
    } catch {
      toast.error('Não foi possível conectar ao servidor.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{target.mode === 'create' ? 'Adicionar usuário' : 'Editar usuário'}</DialogTitle>
          <DialogDescription>
            {target.mode === 'external'
              ? 'As alterações são gravadas somente no DocFlows. O banco de origem não é alterado, e a senha continua sendo a dele.'
              : 'Usuário do banco interno do DocFlows.'}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ue-name">Nome *</Label>
              <Input id="ue-name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ue-username">Usuário *</Label>
              <Input id="ue-username" className="font-mono text-sm" value={form.username} readOnly={target.mode === 'external'} autoCapitalize="none" onChange={(e) => set({ username: e.target.value })} placeholder="joao.silva" />
            </div>
            {target.mode !== 'external' && (
              <div className="space-y-1.5">
                <Label htmlFor="ue-password">{target.mode === 'create' ? 'Senha *' : 'Nova senha'}</Label>
                <Input id="ue-password" type="password" autoComplete="new-password" value={form.password} onChange={(e) => set({ password: e.target.value })} placeholder={target.mode === 'create' ? 'Mínimo 6 caracteres' : 'Deixe vazio para manter'} />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="ue-email">E-mail</Label>
              <Input id="ue-email" type="email" autoCapitalize="none" value={form.email} maxLength={254} onChange={(e) => set({ email: e.target.value })} placeholder="nome@evertontransportes.com.br" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ue-job">Cargo</Label>
              <Input id="ue-job" value={form.jobTitle} onChange={(e) => set({ jobTitle: e.target.value })} placeholder="Analista de Logística" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ue-anydesk">Anydesk</Label>
              <Input id="ue-anydesk" value={form.anydesk} maxLength={LIMITS.anydesk} onChange={(e) => set({ anydesk: e.target.value })} placeholder="Preenche os próximos chamados" />
            </div>
            <div className="space-y-1.5">
              <Label>Setor</Label>
              <Select value={form.sectorId} onValueChange={(v) => set({ sectorId: v, coordinationId: 'none' })}>
                <SelectTrigger aria-label="Setor"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhum</SelectItem>
                  {sectors.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Coordenação</Label>
              <Select value={form.coordinationId} onValueChange={(v) => set({ coordinationId: v })} disabled={form.sectorId === 'none'}>
                <SelectTrigger aria-label="Coordenação"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhuma</SelectItem>
                  {sectorCoords.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Perfil *</Label>
              <Select value={form.roleId} onValueChange={(v) => set({ roleId: v })}>
                <SelectTrigger aria-label="Perfil"><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{roles.map((r) => <SelectItem key={r.id} value={String(r.id)}>{r.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Nível no organograma</Label>
              <Select value={form.orgLevel} onValueChange={(v) => set({ orgLevel: v })}>
                <SelectTrigger aria-label="Nível no organograma"><SelectValue /></SelectTrigger>
                <SelectContent>{ORG_LEVELS.map((l) => <SelectItem key={l} value={l}>{ORG_LEVEL_LABEL[l]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          <fieldset className="space-y-3 rounded-md border p-3" disabled={isAdminRole}>
            <legend className="px-1 text-sm font-medium">O que este usuário pode usar</legend>
            {isAdminRole && <p className="text-xs text-muted-foreground">Administradores acessam todos os módulos.</p>}
            {GROUPS.map((group) => (
              <div key={group} className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group}</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {MODULES.filter((m) => m.group === group).map((m) => (
                    <div key={m.key} className="flex items-center gap-2">
                      <Checkbox id={`ue-${m.key}`} checked={isAdminRole || !form.blockedModules.includes(m.key)} disabled={isAdminRole} onCheckedChange={(v) => toggleModule(m.key, v === true)} />
                      <Label htmlFor={`ue-${m.key}`} className="font-normal">{m.label}</Label>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>

          <div className="flex items-center justify-between rounded-md border px-3 py-2">
            <div>
              <Label htmlFor="ue-active">{form.isActive ? 'Ativo' : 'Inativo'}</Label>
              <p className="text-xs text-muted-foreground">Usuário inativo não entra no DocFlows.</p>
            </div>
            <Switch id="ue-active" checked={form.isActive} onCheckedChange={(v) => set({ isActive: v })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
