'use client'

import { useCallback, useEffect, useState } from 'react'
import { FileBarChart, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Access = { userId: number | null; sectorId: number | null }
type Report = { id: number; name: string; description: string | null; url: string | null; sectorId: number; isActive: boolean; access: Access[] }
type Data = { reports: Report[]; sectors: { id: number; name: string }[]; users: { id: number; name: string; sectorId: number | null }[] }
type Draft = { id: number | null; name: string; description: string; url: string; sectorId: string; isActive: boolean; sectorIds: number[]; userIds: number[] }

const EMPTY: Draft = { id: null, name: '', description: '', url: '', sectorId: '', isActive: true, sectorIds: [], userIds: [] }

const toDraft = (r: Report): Draft => ({
  id: r.id, name: r.name, description: r.description ?? '', url: r.url ?? '', sectorId: String(r.sectorId), isActive: r.isActive,
  sectorIds: r.access.flatMap((a) => (a.sectorId ? [a.sectorId] : [])),
  userIds: r.access.flatMap((a) => (a.userId ? [a.userId] : [])),
})

const toggle = (list: number[], id: number, on: boolean) => (on ? [...list, id] : list.filter((x) => x !== id))

export function ReportsManagement() {
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/reports').catch(() => null)
    setFailed(!res?.ok)
    if (res?.ok) setData(await res.json())
  }, [])
  useEffect(() => { void load() }, [load])

  const set = (patch: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...patch } : d))
  const open = (next: Draft) => { setSearch(''); setDraft(next) }

  async function save() {
    if (!draft) return
    setSaving(true)
    const res = await fetch(draft.id ? `/api/admin/reports/${draft.id}` : '/api/admin/reports', {
      method: draft.id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) return toast.error((await res?.json().catch(() => null))?.error ?? 'Não foi possível salvar.')
    toast.success('Relatório salvo')
    setDraft(null)
    void load()
  }

  async function remove(r: Report) {
    if (!confirm(`Excluir o relatório "${r.name}"?`)) return
    const res = await fetch(`/api/admin/reports/${r.id}`, { method: 'DELETE' }).catch(() => null)
    if (res?.ok) toast.success('Relatório excluído')
    else toast.error('Não foi possível excluir.')
    void load()
  }

  const sectorName = (id: number) => data?.sectors.find((s) => s.id === id)?.name ?? '—'
  function releasedTo(r: Report) {
    const sectors = r.access.flatMap((a) => (a.sectorId ? [`Setor ${sectorName(a.sectorId)}`] : []))
    const users = r.access.filter((a) => a.userId).length
    return [...sectors, ...(users ? [`${users} usuário(s)`] : [])].join(', ') || 'Somente administradores'
  }

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1200px] space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><FileBarChart className="h-6 w-6 text-primary" /> Cadastrar Relatórios</h1>
            <p className="text-sm text-muted-foreground">Defina o setor de cada relatório e libere por usuário ou para o setor inteiro.</p>
          </div>
          <Button onClick={() => open(EMPTY)} disabled={!data}><Plus className="mr-2 h-4 w-4" /> Adicionar relatório</Button>
        </div>

        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Relatório</TableHead>
                <TableHead>Submenu (setor)</TableHead>
                <TableHead>Liberado para</TableHead>
                <TableHead className="w-24"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.reports.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}{!r.isActive && <span className="ml-2 text-xs text-muted-foreground">(inativo)</span>}</TableCell>
                  <TableCell>{sectorName(r.sectorId)}</TableCell>
                  <TableCell className="text-sm">{releasedTo(r)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button variant="ghost" size="icon" aria-label={`Editar ${r.name}`} onClick={() => open(toDraft(r))}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label={`Excluir ${r.name}`} onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!data?.reports.length && (
                <TableRow>
                  <TableCell colSpan={4} className="py-12 text-center text-sm text-muted-foreground">
                    {failed ? 'Não foi possível carregar. Recarregue a página.' : data ? 'Nenhum relatório cadastrado.' : 'Carregando...'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={!!draft} onOpenChange={(v) => { if (!v) setDraft(null) }}>
        {draft && data && (
          <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{draft.id ? 'Editar relatório' : 'Novo relatório'}</DialogTitle>
              <DialogDescription>Sem nenhuma liberação, só administradores veem o relatório.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="r-name">Nome</Label>
                <Input id="r-name" value={draft.name} maxLength={150} onChange={(e) => set({ name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Setor (submenu onde aparece)</Label>
                <Select value={draft.sectorId} onValueChange={(sectorId) => set({ sectorId })}>
                  <SelectTrigger><SelectValue placeholder="Escolha o setor" /></SelectTrigger>
                  <SelectContent>{data.sectors.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-desc">Descrição</Label>
                <Input id="r-desc" value={draft.description} maxLength={500} onChange={(e) => set({ description: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="r-url">Link do relatório (opcional)</Label>
                <Input id="r-url" value={draft.url} maxLength={1000} placeholder="https://" onChange={(e) => set({ url: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={draft.isActive} onCheckedChange={(v) => set({ isActive: v === true })} /> Ativo
              </label>

              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Liberar para o setor inteiro</legend>
                {data.sectors.map((s) => (
                  <label key={s.id} className="flex items-center gap-2 text-sm">
                    <Checkbox checked={draft.sectorIds.includes(s.id)} onCheckedChange={(v) => set({ sectorIds: toggle(draft.sectorIds, s.id, v === true) })} /> {s.name}
                  </label>
                ))}
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="mb-1 text-sm font-medium">Liberar por usuário</legend>
                <Input value={search} placeholder="Buscar usuário" aria-label="Buscar usuário" onChange={(e) => setSearch(e.target.value)} />
                <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border p-3">
                  {data.users.filter((u) => u.name.toLowerCase().includes(search.trim().toLowerCase())).map((u) => (
                    <label key={u.id} className="flex items-center gap-2 text-sm">
                      <Checkbox checked={draft.userIds.includes(u.id)} onCheckedChange={(v) => set({ userIds: toggle(draft.userIds, u.id, v === true) })} />
                      {u.name} {u.sectorId && <span className="text-xs text-muted-foreground">· {sectorName(u.sectorId)}</span>}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
              <Button onClick={save} disabled={saving || !draft.name.trim() || !draft.sectorId}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
