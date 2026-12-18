'use client'

import { useCallback, useEffect, useState } from 'react'
import { Clock, FileBarChart, Keyboard, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { ReportSqlDialog } from '@/components/reports/report-sql-dialog'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { isBuiltInReport, REPORT_KINDS, type ReportKind } from '@/lib/report-kinds'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Access = { userId: number | null; sectorId: number | null }
type Report = { id: number; name: string; description: string | null; url: string | null; kind: string; dataSourceId: number | null; refreshLimit: number; autoRefresh: boolean; autoTimes: string[] | null; sectorId: number; isActive: boolean; access: Access[] }
type Data = { reports: Report[]; sectors: { id: number; name: string }[]; users: { id: number; name: string; sectorId: number | null }[]; dataSources: { id: number; name: string }[] }
type Draft = { id: number | null; name: string; description: string; url: string; kind: ReportKind; dataSourceId: string; refreshLimit: string; autoRefresh: boolean; autoTimes: string[]; sectorId: string; isActive: boolean; sectorIds: number[]; userIds: number[] }

const EMPTY: Draft = { id: null, name: '', description: '', url: '', kind: 'LINK', dataSourceId: '', refreshLimit: '5', autoRefresh: false, autoTimes: [], sectorId: '', isActive: true, sectorIds: [], userIds: [] }

const toDraft = (r: Report): Draft => ({
  id: r.id, name: r.name, description: r.description ?? '', url: r.url ?? '', kind: (r.kind in REPORT_KINDS ? r.kind : 'LINK') as ReportKind, dataSourceId: r.dataSourceId ? String(r.dataSourceId) : '', refreshLimit: String(r.refreshLimit ?? 5), autoRefresh: !!r.autoRefresh, autoTimes: Array.isArray(r.autoTimes) ? r.autoTimes : [], sectorId: String(r.sectorId), isActive: r.isActive,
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
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [mapping, setMapping] = useState<Report | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/reports').catch(() => null)
    setFailed(!res?.ok)
    if (res?.ok) setData(await res.json())
  }, [])
  useEffect(() => { void load() }, [load])

  // F2 abre o SQL do relatório selecionado (ou do que está sendo editado), como em Usuários
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'F2') return
      e.preventDefault()
      if (mapping) return
      const id = draft?.id ?? selectedId
      const report = data?.reports.find((r) => r.id === id)
      if (!report) return toast.info('Selecione um relatório da lista e pressione F2.')
      if (!REPORT_KINDS[report.kind as ReportKind]?.needsDatabase) return toast.info('Este relatório é um link externo e não tem SQL.')
      setDraft(null)
      setMapping(report)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, draft, selectedId, mapping])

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
            <p className="text-sm text-muted-foreground">Defina o setor de cada relatório e libere por usuário ou para o setor inteiro. Selecione um relatório e pressione F2 para mapear o SQL.</p>
          </div>
          <Button onClick={() => open(EMPTY)} disabled={!data}><Plus className="mr-2 h-4 w-4" /> Adicionar relatório</Button>
        </div>

        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Relatório</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Submenu (setor)</TableHead>
                <TableHead>Liberado para</TableHead>
                <TableHead className="w-32"><span className="sr-only">Ações</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.reports.map((r) => (
                <TableRow key={r.id} className={cn('cursor-pointer', selectedId === r.id && 'bg-muted/60')} onClick={() => setSelectedId(r.id)}>
                  <TableCell className="font-medium">{r.name}{!r.isActive && <span className="ml-2 text-xs text-muted-foreground">(inativo)</span>}</TableCell>
                  <TableCell className="text-sm">
                    {REPORT_KINDS[r.kind as ReportKind]?.label ?? r.kind}
                    {REPORT_KINDS[r.kind as ReportKind]?.needsDatabase && (
                      <span className="block text-xs text-muted-foreground">
                        até {r.refreshLimit}/dia{r.autoRefresh && r.autoTimes?.length ? ` · auto: ${r.autoTimes.join(', ')}` : ''}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{sectorName(r.sectorId)}</TableCell>
                  <TableCell className="text-sm">{releasedTo(r)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      {REPORT_KINDS[r.kind as ReportKind]?.needsDatabase && (
                        <Button variant="ghost" size="icon" aria-label={`Mapear SQL de ${r.name} (F2)`} title="Mapear SQL (F2)" onClick={() => setMapping(r)}><Keyboard className="h-4 w-4" /></Button>
                      )}
                      <Button variant="ghost" size="icon" aria-label={`Editar ${r.name}`} onClick={() => open(toDraft(r))}><Pencil className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" aria-label={`Excluir ${r.name}`} onClick={() => remove(r)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!data?.reports.length && (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-sm text-muted-foreground">
                    {failed ? 'Não foi possível carregar. Recarregue a página.' : data ? 'Nenhum relatório cadastrado.' : 'Carregando...'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <ReportSqlDialog report={mapping} onClose={() => { setMapping(null); void load() }} />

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
                <Label>Tipo</Label>
                <Select value={draft.kind} onValueChange={(kind) => set({ kind: kind as ReportKind })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(REPORT_KINDS) as ReportKind[]).map((k) => <SelectItem key={k} value={k}>{REPORT_KINDS[k].label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {REPORT_KINDS[draft.kind].needsDatabase && (
                <div className="space-y-1.5">
                  <Label>Conexão do banco (PostgreSQL)</Label>
                  <Select value={draft.dataSourceId} onValueChange={(dataSourceId) => set({ dataSourceId })}>
                    <SelectTrigger><SelectValue placeholder="Escolha a conexão" /></SelectTrigger>
                    <SelectContent>{data.dataSources.map((d) => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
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
              {!isBuiltInReport(draft.kind) && (
                <div className="space-y-1.5">
                  <Label htmlFor="r-url">Link do relatório (opcional)</Label>
                  <Input id="r-url" value={draft.url} maxLength={1000} placeholder="https://" onChange={(e) => set({ url: e.target.value })} />
                </div>
              )}
              {REPORT_KINDS[draft.kind].needsDatabase && (
                <fieldset className="space-y-3 rounded-lg border p-3">
                  <legend className="px-1 text-sm font-medium">Atualização dos dados</legend>
                  <div className="space-y-1.5">
                    <Label htmlFor="r-limit">Limite de atualizações por dia</Label>
                    <Input id="r-limit" type="number" min={1} max={50} value={draft.refreshLimit} className="w-28" onChange={(e) => set({ refreshLimit: e.target.value })} />
                    <p className="text-xs text-muted-foreground">Cada consulta ao banco conta (manual ou automática). Quem só abre o relatório lê os dados guardados e não gasta o limite.</p>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <Switch checked={draft.autoRefresh} onCheckedChange={(v) => set({ autoRefresh: v })} aria-label="Atualização automática" /> Atualizar automaticamente nos horários abaixo
                  </label>
                  {draft.autoRefresh && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {draft.autoTimes.map((t) => (
                          <Badge key={t} variant="secondary" className="gap-1 pr-1">
                            <Clock className="h-3 w-3" /> {t}
                            <button type="button" aria-label={`Remover horário ${t}`} className="rounded p-0.5 hover:bg-muted" onClick={() => set({ autoTimes: draft.autoTimes.filter((x) => x !== t) })}><X className="h-3 w-3" /></button>
                          </Badge>
                        ))}
                        {draft.autoTimes.length === 0 && <span className="text-xs text-muted-foreground">Nenhum horário. Adicione abaixo.</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Input id="r-time" type="time" aria-label="Novo horário" className="w-32"
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('r-time-add')?.click() } }} />
                        <Button id="r-time-add" type="button" variant="outline" size="sm" onClick={() => {
                          const el = document.getElementById('r-time') as HTMLInputElement
                          if (el.value && !draft.autoTimes.includes(el.value)) set({ autoTimes: [...draft.autoTimes, el.value].sort() })
                          el.value = ''
                        }}>Adicionar horário</Button>
                      </div>
                      <p className="text-xs text-muted-foreground">Horário de Brasília. Cada horário reserva uma vaga do limite diário, e as atualizações manuais usam as vagas que sobram.</p>
                    </div>
                  )}
                </fieldset>
              )}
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
              <Button onClick={save} disabled={saving || !draft.name.trim() || !draft.sectorId || (REPORT_KINDS[draft.kind].needsDatabase && !draft.dataSourceId)}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
