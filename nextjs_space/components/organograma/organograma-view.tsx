'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { Topbar } from '@/components/layout/topbar'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FadeIn } from '@/components/ui/animate'
import { ORG_LEVELS, ORG_LEVEL_LABEL, ORG_LEVEL_PLURAL, ORG_LEVEL_DESCRIPTION, type OrgLevel } from '@/lib/org-chart'
import { Search, Pencil, Loader2, RefreshCw, AlertCircle, Network, Users, Building2 } from 'lucide-react'
import { toast } from 'sonner'

type OrgUser = {
  id: number
  name: string
  username: string | null
  email: string
  jobTitle: string | null
  orgLevel: OrgLevel
  orgOrder: number
  isActive: boolean
  sector: { id: number; name: string } | null
  coordination: { id: number; name: string } | null
  role: { name: string; label: string }
}

type Sector = { id: number; name: string; slug: string; isActive: boolean }
type Coordination = { id: number; name: string; sectorId: number }

type Payload = {
  sectors: Sector[]
  coordinations: Coordination[]
  users: OrgUser[]
  canEdit: boolean
}

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function levelRing(level: OrgLevel): string {
  if (level === 'DIRETOR') return 'bg-primary text-primary-foreground'
  if (level === 'GESTOR') return 'bg-foreground text-background'
  if (level === 'COORDENADOR') return 'bg-foreground/70 text-background'
  return 'bg-muted text-foreground border border-border'
}

function levelBorder(level: OrgLevel): string {
  if (level === 'DIRETOR') return 'border-l-4 border-l-primary'
  if (level === 'GESTOR') return 'border-l-4 border-l-foreground'
  if (level === 'COORDENADOR') return 'border-l-4 border-l-foreground/50'
  return 'border-l-4 border-l-border'
}

function PersonCard({
  user,
  canEdit,
  onEdit,
}: {
  user: OrgUser
  canEdit: boolean
  onEdit: (user: OrgUser) => void
}) {
  const cargo = user.jobTitle?.trim() || 'Cargo não definido'
  const local = [user.sector?.name, user.coordination?.name].filter(Boolean).join(' · ')
  return (
    <button
      type="button"
      onClick={() => canEdit && onEdit(user)}
      disabled={!canEdit}
      className={`group relative w-full max-w-[240px] rounded-xl border bg-card p-3 text-left shadow-sm transition ${levelBorder(
        user.orgLevel
      )} ${canEdit ? 'hover:-translate-y-0.5 hover:border-primary/70 hover:shadow-md' : 'cursor-default'} ${
        user.isActive ? '' : 'opacity-60'
      }`}
      title={canEdit ? 'Definir cargo e nível' : user.name}
    >
      <div className="flex items-start gap-3">
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold ${levelRing(user.orgLevel)}`}>
          {initials(user.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-tight">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{cargo}</p>
          {local && <p className="mt-0.5 truncate text-[11px] text-muted-foreground/80">{local}</p>}
        </div>
      </div>
      {canEdit && (
        <Pencil className="absolute right-2 top-2 h-3.5 w-3.5 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
      )}
    </button>
  )
}

function LevelRow({
  level,
  users,
  canEdit,
  onEdit,
}: {
  level: OrgLevel
  users: OrgUser[]
  canEdit: boolean
  onEdit: (user: OrgUser) => void
}) {
  return (
    <div className="w-full">
      <div className="mb-3 flex items-center justify-center gap-2">
        <span className="h-px w-6 bg-border" />
        <span className="rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
          {ORG_LEVEL_PLURAL[level]}
          <span className="ml-2 font-mono text-muted-foreground">{users.length}</span>
        </span>
        <span className="h-px w-6 bg-border" />
      </div>
      {users.length === 0 ? (
        <p className="text-center text-xs text-muted-foreground">
          Nenhum {ORG_LEVEL_LABEL[level].toLowerCase()} definido.
        </p>
      ) : (
        <div className="flex flex-wrap items-stretch justify-center gap-3">
          {users.map((u) => (
            <PersonCard key={u.id} user={u} canEdit={canEdit} onEdit={onEdit} />
          ))}
        </div>
      )}
    </div>
  )
}

export function OrganogramaView() {
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [sectorFilter, setSectorFilter] = useState('all')
  const [onlyActive, setOnlyActive] = useState(true)
  const [editing, setEditing] = useState<OrgUser | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    orgLevel: 'COLABORADOR' as OrgLevel,
    jobTitle: '',
    sectorId: 'none',
    coordinationId: 'none',
    orgOrder: '0',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/organograma', { cache: 'no-store' })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error ?? 'Falha ao carregar o organograma.')
      setData(json)
    } catch (e: any) {
      setError(e?.message ?? 'Falha ao carregar o organograma.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const list = data?.users ?? []
    const term = search.trim().toLowerCase()
    return list.filter((u) => {
      if (onlyActive && !u.isActive) return false
      if (sectorFilter !== 'all' && String(u.sector?.id ?? 'none') !== sectorFilter) return false
      if (!term) return true
      return [u.name, u.username, u.email, u.jobTitle, u.sector?.name, u.coordination?.name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term))
    })
  }, [data, search, sectorFilter, onlyActive])

  const byLevel = useMemo(() => {
    const map: Record<OrgLevel, OrgUser[]> = { DIRETOR: [], GESTOR: [], COORDENADOR: [], COLABORADOR: [] }
    for (const u of filtered) map[u.orgLevel].push(u)
    return map
  }, [filtered])

  const colaboradoresPorSetor = useMemo(() => {
    const groups = new Map<string, OrgUser[]>()
    for (const u of byLevel.COLABORADOR) {
      const key = u.sector?.name ?? 'Sem setor'
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(u)
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  }, [byLevel])

  function openEdit(user: OrgUser) {
    setEditing(user)
    setForm({
      orgLevel: user.orgLevel,
      jobTitle: user.jobTitle ?? '',
      sectorId: user.sector ? String(user.sector.id) : 'none',
      coordinationId: user.coordination ? String(user.coordination.id) : 'none',
      orgOrder: String(user.orgOrder ?? 0),
    })
  }

  async function save() {
    if (!editing) return
    setSaving(true)
    try {
      const res = await fetch('/api/organograma', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: editing.id,
          orgLevel: form.orgLevel,
          jobTitle: form.jobTitle,
          sectorId: form.sectorId,
          coordinationId: form.coordinationId,
          orgOrder: Number(form.orgOrder) || 0,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error ?? 'Falha ao salvar.')
      toast.success('Cargo atualizado no organograma.')
      setEditing(null)
      await load()
    } catch (e: any) {
      toast.error(e?.message ?? 'Falha ao salvar.')
    } finally {
      setSaving(false)
    }
  }

  const coordsForSector = useMemo(() => {
    if (!data) return []
    if (form.sectorId === 'none') return data.coordinations
    return data.coordinations.filter((c) => String(c.sectorId) === form.sectorId)
  }, [data, form.sectorId])

  const total = filtered.length

  return (
    <div className="flex flex-col">
      <Topbar title="Organograma" />
      <div className="p-4 sm:p-6 space-y-6">
        <FadeIn>
          <div className="relative overflow-hidden rounded-2xl bg-neutral-950 p-6 text-neutral-100 shadow-lg">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-primary/20 blur-3xl" />
            <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-black ring-1 ring-white/10">
                  <Image src="/rodoeverton-icon.png" alt="Rodoeverton Transportes" fill className="object-contain p-1" sizes="56px" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-primary">Rodoeverton Transportes</p>
                  <h1 className="font-display text-2xl font-bold tracking-tight">Organograma de setores e cargos</h1>
                  <p className="mt-1 max-w-xl text-sm text-neutral-400">
                    Estrutura hierárquica montada a partir dos usuários cadastrados. Administradores definem o cargo e o nível de cada pessoa.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ORG_LEVELS.map((level) => (
                  <div key={level} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-center">
                    <p className="font-display text-xl font-bold text-primary">{byLevel[level].length}</p>
                    <p className="text-[10px] uppercase tracking-wider text-neutral-400">{ORG_LEVEL_LABEL[level]}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </FadeIn>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, cargo ou setor..."
                className="pl-9"
              />
            </div>
            <select value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)} className={`${selectClass} sm:w-56`}>
              <option value="all">Todos os setores</option>
              {(data?.sectors ?? []).map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
              <option value="none">Sem setor</option>
            </select>
            <div className="flex items-center gap-2">
              <Switch id="only-active" checked={onlyActive} onCheckedChange={setOnlyActive} />
              <Label htmlFor="only-active" className="text-xs text-muted-foreground">
                Somente ativos
              </Label>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Atualizar
          </Button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando organograma...
          </div>
        ) : total === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-14 text-center">
              <Network className="h-8 w-8 text-muted-foreground" />
              <p className="font-medium">Nenhum usuário encontrado</p>
              <p className="max-w-md text-sm text-muted-foreground">
                Ajuste a busca ou o filtro de setor. Os usuários vêm de Administração → Usuários.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="rounded-2xl border bg-muted/30 p-4 sm:p-6">
            <div className="flex flex-col items-center">
              <LevelRow level="DIRETOR" users={byLevel.DIRETOR} canEdit={!!data?.canEdit} onEdit={openEdit} />
              <div className="org-connector my-1 h-6" />
              <LevelRow level="GESTOR" users={byLevel.GESTOR} canEdit={!!data?.canEdit} onEdit={openEdit} />
              <div className="org-connector my-1 h-6" />
              <LevelRow level="COORDENADOR" users={byLevel.COORDENADOR} canEdit={!!data?.canEdit} onEdit={openEdit} />
              <div className="org-connector my-1 h-6" />

              <div className="w-full">
                <div className="mb-3 flex items-center justify-center gap-2">
                  <span className="h-px w-6 bg-border" />
                  <span className="rounded-full border border-border bg-card px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
                    Colaboradores
                    <span className="ml-2 font-mono text-muted-foreground">{byLevel.COLABORADOR.length}</span>
                  </span>
                  <span className="h-px w-6 bg-border" />
                </div>

                {colaboradoresPorSetor.length === 0 ? (
                  <p className="text-center text-xs text-muted-foreground">Nenhum colaborador definido.</p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {colaboradoresPorSetor.map(([sectorName, users]) => (
                      <div key={sectorName} className="rounded-xl border bg-card p-3 shadow-sm">
                        <div className="mb-3 flex items-center gap-2 border-b pb-2">
                          <Building2 className="h-4 w-4 text-primary" />
                          <p className="truncate text-sm font-semibold">{sectorName}</p>
                          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                            {users.length}
                          </span>
                        </div>
                        <div className="grid gap-2">
                          {users.map((u) => (
                            <PersonCard key={u.id} user={u} canEdit={!!data?.canEdit} onEdit={openEdit} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {ORG_LEVELS.map((level) => (
            <div key={level} className="rounded-xl border bg-card p-3">
              <div className="flex items-center gap-2">
                <span className={`grid h-7 w-7 place-items-center rounded-full text-[10px] font-bold ${levelRing(level)}`}>
                  {ORG_LEVEL_LABEL[level].slice(0, 1)}
                </span>
                <p className="text-sm font-semibold">{ORG_LEVEL_LABEL[level]}</p>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{ORG_LEVEL_DESCRIPTION[level]}</p>
            </div>
          ))}
        </div>

        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Users className="h-3.5 w-3.5" />
          {total} pessoa{total === 1 ? '' : 's'} no organograma
          {data?.canEdit ? ' · clique em um cartão para definir cargo e nível' : ''}
        </p>
      </div>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Definir cargo no organograma</DialogTitle>
            <DialogDescription>{editing?.name}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label>Nível hierárquico</Label>
              <select
                value={form.orgLevel}
                onChange={(e) => setForm((f) => ({ ...f, orgLevel: e.target.value as OrgLevel }))}
                className={selectClass}
              >
                {ORG_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {ORG_LEVEL_LABEL[level]} — {ORG_LEVEL_DESCRIPTION[level]}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="job-title">Cargo</Label>
              <Input
                id="job-title"
                value={form.jobTitle}
                onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))}
                placeholder="Ex.: Diretor de Operações"
                maxLength={120}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Setor</Label>
                <select
                  value={form.sectorId}
                  onChange={(e) => setForm((f) => ({ ...f, sectorId: e.target.value, coordinationId: 'none' }))}
                  className={selectClass}
                >
                  <option value="none">Sem setor</option>
                  {(data?.sectors ?? []).map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid gap-2">
                <Label>Coordenação</Label>
                <select
                  value={form.coordinationId}
                  onChange={(e) => setForm((f) => ({ ...f, coordinationId: e.target.value }))}
                  className={selectClass}
                >
                  <option value="none">Sem coordenação</option>
                  {coordsForSector.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-2 sm:w-40">
              <Label htmlFor="org-order">Ordem no nível</Label>
              <Input
                id="org-order"
                type="number"
                value={form.orgOrder}
                onChange={(e) => setForm((f) => ({ ...f, orgOrder: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
