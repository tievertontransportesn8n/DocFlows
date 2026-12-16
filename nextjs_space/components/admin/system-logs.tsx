'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, History, Loader2, RefreshCw, Settings2, X } from 'lucide-react'
import { toast } from 'sonner'
import { LogSettingsDialog } from '@/components/admin/log-settings-dialog'
import { Topbar } from '@/components/layout/topbar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FadeIn } from '@/components/ui/animate'
import { cn } from '@/lib/utils'
import { KIND_LABELS, LOG_ACTIONS, LOG_SCREENS, screenLabel, type ActionKind, type LogMetadata } from '@/lib/audit-catalog'
import { formatDuration, sessionSeconds, sessionStatus } from '@/lib/log-format'

type LogUser = { id: number; name: string; username: string | null } | null
type LogItem = {
  id: number; action: string; screen: string | null; metadata: LogMetadata | null
  ipAddress: string | null; createdAt: string; user: LogUser
}
type SessionItem = {
  id: number; startedAt: string; lastSeenAt: string; endedAt: string | null
  endReason: string | null; ipAddress: string | null; user: LogUser
}
type View = 'activity' | 'sessions'
type Result =
  | { view: 'activity'; items: LogItem[]; total: number; pageSize: number }
  | { view: 'sessions'; items: SessionItem[]; total: number; pageSize: number }

const KIND_STYLES: Record<ActionKind, string> = {
  access: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  create: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  update: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  delete: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
  alert: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
}

const DEFAULT_FILTERS = { screen: 'all', userId: 'all', kind: 'all', period: '7', from: '', to: '' }
type Filters = typeof DEFAULT_FILTERS

const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  })

/** Início do dia local de "yyyy-mm-dd", com deslocamento em dias. */
function dayStart(value: string, offset = 0) {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d + offset)
}

function periodRange(f: Filters): { from?: Date; to?: Date } {
  if (f.period === 'all') return {}
  if (f.period === 'custom') {
    return { from: f.from ? dayStart(f.from) : undefined, to: f.to ? dayStart(f.to, 1) : undefined }
  }
  const now = new Date()
  return { from: new Date(now.getFullYear(), now.getMonth(), now.getDate() - (Number(f.period) - 1)) }
}

function buildParams(view: View, filters: Filters) {
  const params = new URLSearchParams()
  const { from, to } = periodRange(filters)
  if (from) params.set('from', from.toISOString())
  if (to) params.set('to', to.toISOString())
  if (filters.userId !== 'all') params.set('userId', filters.userId)
  if (view === 'activity') {
    if (filters.screen !== 'all') params.set('screen', filters.screen)
    if (filters.kind !== 'all') params.set('kind', filters.kind)
  }
  return params
}

export function SystemLogs() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [view, setView] = useState<View>('activity')
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<Result | null>(null)
  const [users, setUsers] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef(0)

  const invalidRange = filters.period === 'custom' && !!filters.from && !!filters.to && filters.from > filters.to

  const load = useCallback(async () => {
    const current = ++request.current
    if (invalidRange) { setLoading(false); return }
    setLoading(true)
    setError('')
    const params = buildParams(view, filters)
    params.set('page', String(page))
    try {
      const res = await fetch(`/api/admin/logs${view === 'sessions' ? '/sessions' : ''}?${params}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (current !== request.current) return
      if (!res.ok) throw new Error(data?.error)
      setResult({ view, ...data })
      if (data.users) setUsers(data.users)
    } catch (e: any) {
      if (current === request.current) setError(e?.message || 'Não foi possível carregar os logs.')
    } finally {
      if (current === request.current) setLoading(false)
    }
  }, [view, filters, page, invalidRange])

  useEffect(() => { load() }, [load])

  async function exportCsv() {
    setExporting(true)
    try {
      const params = buildParams(view, filters)
      params.set('view', view)
      params.set('tz', Intl.DateTimeFormat().resolvedOptions().timeZone)
      const res = await fetch(`/api/admin/logs/export?${params}`, { cache: 'no-store' })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error)
      const url = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      const d = new Date()
      const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
      link.href = url
      link.download = `logs-${view === 'sessions' ? 'sessoes' : 'atividades'}-${day}.csv`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      const exported = Number(res.headers.get('X-Exported-Rows'))
      const all = Number(res.headers.get('X-Total-Rows'))
      if (exported < all) toast.warning(`Exportados os ${exported.toLocaleString('pt-BR')} registros mais recentes de ${all.toLocaleString('pt-BR')}. Reduza o período para exportar o restante.`)
      else toast.success(`${exported.toLocaleString('pt-BR')} ${exported === 1 ? 'registro exportado' : 'registros exportados'}`)
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível exportar os logs.')
    } finally {
      setExporting(false)
    }
  }

  const setFilter = (patch: Partial<Filters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1) }
  const changeView = (v: string) => { setView(v as View); setPage(1) }

  const shown = result?.view === view ? result : null
  const total = shown?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / (shown?.pageSize ?? 50)))
  const filtered = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS)

  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2">
                <History className="h-6 w-6 text-primary" /> Logs do sistema
              </h1>
              <p className="text-muted-foreground text-sm">Histórico de acessos e ações dos usuários.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
                <Settings2 className="mr-1.5 h-4 w-4" /> Configurar
              </Button>
              <Button variant="outline" size="sm" onClick={exportCsv} disabled={exporting || loading || invalidRange || total === 0}>
                {exporting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Download className="mr-1.5 h-4 w-4" />}
                Exportar CSV
              </Button>
              <Button variant="outline" size="sm" onClick={load} disabled={loading}>
                {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
                Atualizar
              </Button>
            </div>
          </div>
        </FadeIn>

        <LogSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} onSaved={load} />

        <Tabs value={view} onValueChange={changeView}>
          <TabsList>
            <TabsTrigger value="activity">Atividades</TabsTrigger>
            <TabsTrigger value="sessions">Sessões</TabsTrigger>
          </TabsList>
        </Tabs>

        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-end gap-3">
              {view === 'activity' && (
                <FilterSelect id="log-screen" label="Tela" value={filters.screen} onChange={(screen) => setFilter({ screen })}
                  className="w-full sm:w-60" options={[{ value: 'all', label: 'Todas as telas' }, ...LOG_SCREENS]} />
              )}
              <FilterSelect id="log-period" label="Período" value={filters.period} onChange={(period) => setFilter({ period })}
                className="w-full sm:w-44" options={[
                  { value: '1', label: 'Hoje' },
                  { value: '7', label: 'Últimos 7 dias' },
                  { value: '30', label: 'Últimos 30 dias' },
                  { value: 'all', label: 'Todo o histórico' },
                  { value: 'custom', label: 'Personalizado' },
                ]} />
              {filters.period === 'custom' && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="log-from">De</Label>
                    <Input id="log-from" type="date" value={filters.from} onChange={(e) => setFilter({ from: e.target.value })} className="w-40" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="log-to">Até</Label>
                    <Input id="log-to" type="date" value={filters.to} onChange={(e) => setFilter({ to: e.target.value })} className="w-40" />
                  </div>
                </>
              )}
              <FilterSelect id="log-user" label="Usuário" value={filters.userId} onChange={(userId) => setFilter({ userId })}
                className="w-full sm:w-52" options={[{ value: 'all', label: 'Todos os usuários' }, ...users.map((u) => ({ value: String(u.id), label: u.name }))]} />
              {view === 'activity' && (
                <FilterSelect id="log-kind" label="Tipo de ação" value={filters.kind} onChange={(kind) => setFilter({ kind })}
                  className="w-full sm:w-44" options={[{ value: 'all', label: 'Todos os tipos' }, ...Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))]} />
              )}
              {filtered && (
                <Button variant="ghost" onClick={() => setFilter(DEFAULT_FILTERS)}><X className="mr-1.5 h-4 w-4" /> Limpar</Button>
              )}
            </div>
            {invalidRange && <p role="alert" className="text-sm text-destructive">A data inicial deve ser anterior à data final.</p>}
          </CardHeader>

          <CardContent className="p-0">
            {error ? (
              <p role="alert" className="border-t p-8 text-center text-sm text-destructive">{error}</p>
            ) : !shown ? (
              <div className="flex items-center gap-2 border-t p-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando logs…
              </div>
            ) : shown.items.length === 0 ? (
              <p className="border-t p-8 text-center text-sm text-muted-foreground">Nenhum registro encontrado com estes filtros.</p>
            ) : (
              <div className={cn('border-t transition-opacity', loading && 'opacity-60')}>
                {shown.view === 'activity' ? <ActivityTable items={shown.items} /> : <SessionsTable items={shown.items} />}
              </div>
            )}
            {shown && !error && total > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
                <span>{total.toLocaleString('pt-BR')} {total === 1 ? 'registro' : 'registros'}</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Página anterior" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span>Página {page} de {pages}</span>
                  <Button variant="outline" size="icon" className="h-8 w-8" aria-label="Próxima página" disabled={page >= pages || loading} onClick={() => setPage(page + 1)}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function FilterSelect({ id, label, value, onChange, options, className }: {
  id: string; label: string; value: string; onChange: (v: string) => void
  options: { value: string; label: string }[]; className?: string
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function UserCell({ user }: { user: LogUser }) {
  if (!user) return <span className="text-muted-foreground">Não identificado</span>
  return (
    <>
      <span className="block font-medium">{user.name}</span>
      {user.username && <span className="block text-xs text-muted-foreground">{user.username}</span>}
    </>
  )
}

function ActivityTable({ items }: { items: LogItem[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Data e hora</TableHead>
          <TableHead>Usuário</TableHead>
          <TableHead>Tela</TableHead>
          <TableHead>Ação</TableHead>
          <TableHead>Detalhes</TableHead>
          <TableHead>IP</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((log) => {
          const info = LOG_ACTIONS[log.action]
          return (
            <TableRow key={log.id} className="align-top">
              <TableCell className="whitespace-nowrap font-mono text-xs">{formatDateTime(log.createdAt)}</TableCell>
              <TableCell className="text-sm"><UserCell user={log.user} /></TableCell>
              <TableCell className="text-sm">{screenLabel(log.screen)}</TableCell>
              <TableCell>
                <Badge variant="outline" className={cn('border-transparent whitespace-nowrap', KIND_STYLES[info?.kind ?? 'update'])}>
                  {info?.label ?? log.action}
                </Badge>
              </TableCell>
              <TableCell className="min-w-[220px] max-w-sm break-words text-sm"><Details data={log.metadata} /></TableCell>
              <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">{log.ipAddress ?? '—'}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

function Details({ data }: { data: LogMetadata | null }) {
  const changes = data?.changes ?? []
  const hasDuration = typeof data?.durationSeconds === 'number'
  if (!data?.name && !data?.details && !changes.length && !hasDuration) return <span className="text-muted-foreground">—</span>
  return (
    <div className="space-y-0.5">
      {data?.name && <p className="font-medium">{data.name}</p>}
      {data?.details && <p className="text-muted-foreground">{data.details}</p>}
      {hasDuration && <p>Tempo de sessão: {formatDuration(data!.durationSeconds!)}</p>}
      {changes.map((c) => (
        <p key={c.field} className="text-xs text-muted-foreground">
          {c.field}: {c.from ?? 'vazio'} → <span className="text-foreground">{c.to ?? 'vazio'}</span>
        </p>
      ))}
    </div>
  )
}

function SessionsTable({ items }: { items: SessionItem[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Usuário</TableHead>
          <TableHead>Início</TableHead>
          <TableHead>Fim</TableHead>
          <TableHead>Tempo de sessão</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead>IP</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((s) => (
          <TableRow key={s.id}>
            <TableCell className="text-sm"><UserCell user={s.user} /></TableCell>
            <TableCell className="whitespace-nowrap font-mono text-xs">{formatDateTime(s.startedAt)}</TableCell>
            <TableCell className="whitespace-nowrap font-mono text-xs">{s.endedAt ? formatDateTime(s.endedAt) : '—'}</TableCell>
            <TableCell className="whitespace-nowrap text-sm">
              {formatDuration(sessionSeconds(s))}
            </TableCell>
            <TableCell>
              <Badge variant="outline" className={cn('border-transparent whitespace-nowrap', s.endedAt ? 'bg-muted text-muted-foreground' : KIND_STYLES.create)}>
                {sessionStatus(s)}
              </Badge>
            </TableCell>
            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">{s.ipAddress ?? '—'}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
