'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Inbox, LifeBuoy, Plus, Search } from 'lucide-react'
import { Topbar } from '@/components/layout/topbar'
import { api, PriorityIcon, StatusPill, TicketDate } from '@/components/tickets/ticket-ui'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { CLOSED_STATUS, TICKET_PRIORITIES, TICKET_STATUSES } from '@/lib/tickets'

type Item = {
  id: number; legacyCode: string | null; title: string; status: string; priority: string; sectorName: string | null
  requesterName: string; assigneeName: string | null; unread: boolean; createdAt: string; lastActivityAt: string
  category: { name: string } | null; subject: { name: string } | null
}
type List = { items: Item[]; total: number; pages: number; summary: { open: number; waiting: number; resolved: number; unassigned: number } }
type Meta = { categories: { id: number; name: string }[]; assigneeNames: string[] }

const ALL = '@all'
const START = { status: 'abertos', category: ALL, priority: ALL, assignee: ALL, q: '', page: 1 }

/** Mesmas colunas no cabeçalho e nas linhas. Em telas menores a linha quebra e o cabeçalho some. */
const columns = (isStaff: boolean) => cn('xl:grid xl:gap-x-4', isStaff ? 'xl:grid-cols-[minmax(0,1fr)_130px_140px_80px_180px_100px]' : 'xl:grid-cols-[minmax(0,1fr)_150px_160px_180px_100px]')

export function TicketsView({ isStaff }: { isStaff: boolean }) {
  const [filters, setFilters] = useState(START)
  const [search, setSearch] = useState('')
  const [data, setData] = useState<List | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const request = useRef(0)

  const apply = (patch: Partial<typeof START>) => setFilters((f) => ({ ...f, page: 1, ...patch }))

  useEffect(() => {
    if (isStaff) api<Meta>('/api/tickets/meta').then(setMeta).catch(() => {})
  }, [isStaff])

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim(), page: 1 })), 350)
    return () => clearTimeout(t)
  }, [search])

  useEffect(() => {
    const load = async () => {
      const current = ++request.current
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(filters)) if (value && value !== ALL) params.set(key, String(value))
      try {
        const result = await api<List>(`/api/tickets?${params}`)
        if (current === request.current) { setData(result); setError('') }
      } catch (e: any) {
        if (current === request.current) setError(e.message)
      } finally {
        if (current === request.current) setLoading(false)
      }
    }
    setLoading(true)
    load()
    const timer = setInterval(load, 60_000)
    return () => { clearInterval(timer); request.current++ }
  }, [filters])

  const s = data?.summary
  const cards = [
    { label: 'Aguardando atendimento', value: s?.waiting, on: { status: 'aguardando', assignee: ALL } },
    { label: 'Sem responsável', value: s?.unassigned, on: { status: 'abertos', assignee: '@none' } },
    { label: 'Em aberto', value: s?.open, on: { status: 'abertos', assignee: ALL } },
    { label: 'Resolvidos', value: s?.resolved, on: { status: 'resolvidos', assignee: ALL } },
  ]
  const tabs = [
    { value: 'abertos', label: 'Em aberto', count: s?.open },
    { value: 'resolvidos', label: 'Resolvidos', count: s?.resolved },
    { value: 'todos', label: 'Todos', count: undefined },
  ]
  const filtered = filters.q || filters.status !== 'abertos' || filters.category !== ALL || filters.priority !== ALL || filters.assignee !== ALL

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1200px] space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><LifeBuoy className="h-6 w-6 text-primary" /> Chamados</h1>
            <p className="mt-1 text-sm text-muted-foreground">{isStaff ? 'Todos os chamados da empresa.' : 'Peça ajuda à TI e acompanhe as respostas.'}</p>
          </div>
          <Button asChild size="lg"><Link href="/chamados/novo"><Plus className="mr-2 h-4 w-4" /> Abrir chamado</Link></Button>
        </div>

        {isStaff ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map((c) => {
              const active = filters.status === c.on.status && filters.assignee === c.on.assignee
              return (
                <button key={c.label} type="button" aria-pressed={active} onClick={() => apply(c.on)} className={cn('rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary', active && 'border-primary ring-1 ring-primary')}>
                  <span className="block text-2xl font-semibold tabular-nums">{c.value?.toLocaleString('pt-BR') ?? '–'}</span>
                  <span className="text-sm text-muted-foreground">{c.label}</span>
                </button>
              )
            })}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1">
            {tabs.map((t) => (
              <Button key={t.value} size="sm" variant={filters.status === t.value ? 'secondary' : 'ghost'} aria-pressed={filters.status === t.value} onClick={() => apply({ status: t.value })}>
                {t.label}{t.count !== undefined && <span className="ml-1.5 text-muted-foreground">{t.count}</span>}
              </Button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar chamados" placeholder={isStaff ? 'Buscar por número, título, conteúdo ou solicitante…' : 'Buscar nos meus chamados…'} className="pl-10" />
          </div>
          {isStaff && <>
            <Filter label="Situação" value={filters.status} onChange={(status) => apply({ status })} options={[
              ['abertos', 'Em aberto'], ['aguardando', 'Aguardando a equipe'], ['todos', 'Todas as situações'], ['resolvidos', 'Resolvidos'],
              ...TICKET_STATUSES.filter((x) => x.value !== CLOSED_STATUS).map((x) => [x.value, x.label]),
            ]} />
            <Filter label="Responsável" value={filters.assignee} onChange={(assignee) => apply({ assignee })} options={[
              [ALL, 'Todos os responsáveis'], ['@me', 'Meus atendimentos'], ['@none', 'Sem responsável'], ...(meta?.assigneeNames ?? []).map((n) => [n, n]),
            ]} />
            <Filter label="Categoria" value={filters.category} onChange={(category) => apply({ category })} options={[[ALL, 'Todas as categorias'], ...(meta?.categories ?? []).map((c) => [String(c.id), c.name])]} />
            <Filter label="Prioridade" value={filters.priority} onChange={(priority) => apply({ priority })} options={[[ALL, 'Todas as prioridades'], ...TICKET_PRIORITIES.map((p) => [p.value, p.label])]} />
          </>}
          {isStaff && filtered && <Button variant="ghost" onClick={() => { setSearch(''); setFilters(START) }}>Limpar</Button>}
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        {/* overflow-clip (e não hidden) para o cabeçalho poder prender na rolagem da página. */}
        <div className={"overflow-clip rounded-xl border bg-card"} aria-busy={loading}>
          {!!data?.items.length && (
            <div className={cn('sticky top-[45px] z-20 hidden border-b bg-muted px-4 py-2.5 text-xs font-semibold text-muted-foreground', columns(isStaff))}>
              <span>Assunto</span>
              <span>Responsável</span>
              <span>Categoria</span>
              {isStaff && <span className="text-center">Prioridade</span>}
              <span className="text-center">Situação</span>
              <span className="text-right">Atualizado</span>
            </div>
          )}
          {!data && !error && Array.from({ length: 5 }, (_, i) => <div key={i} className="border-b p-4 last:border-0"><Skeleton className="h-5 w-1/2" /><Skeleton className="mt-2 h-4 w-1/3" /></div>)}
          {data?.items.length === 0 && (
            <div className="flex flex-col items-center gap-2 p-12 text-center">
              <Inbox className="h-8 w-8 text-muted-foreground" />
              <p className="font-medium">{filtered ? 'Nenhum chamado encontrado' : 'Nenhum chamado em aberto'}</p>
              <p className="text-sm text-muted-foreground">{filtered ? 'Tente mudar a busca ou os filtros.' : 'Quando precisar de ajuda, é só abrir um chamado.'}</p>
            </div>
          )}
          {data?.items.map((t) => (
            <Link key={t.id} href={`/chamados/${t.id}`} className={cn('flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 transition-colors last:border-0 hover:bg-muted/60', columns(isStaff), loading && 'opacity-60')}>
              <div className="min-w-0 flex-1 basis-64">
                <p className={cn('flex items-center gap-2', t.unread ? 'font-semibold' : 'font-medium')}>
                  {t.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-primary" role="img" aria-label="Novidade" />}
                  <span className="truncate" title={t.title}>{t.title}</span>
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {[`#${t.id}`, isStaff && t.legacyCode, isStaff && t.requesterName, isStaff && t.sectorName, t.subject?.name].filter(Boolean).join(' · ')}
                  {t.category && <span className="xl:hidden"> · {t.category.name}</span>}
                </p>
              </div>
              <span className="hidden w-36 truncate text-sm text-muted-foreground md:block xl:w-auto" title={t.assigneeName ?? undefined}>{t.assigneeName ?? 'Sem responsável'}</span>
              <span className="hidden truncate text-sm text-muted-foreground xl:block" title={t.category?.name}>{t.category?.name ?? 'Sem categoria'}</span>
              {isStaff && <span className="flex xl:justify-center"><PriorityIcon value={t.priority} /></span>}
              <span className="flex min-w-0 xl:justify-center"><StatusPill value={t.status} /></span>
              <TicketDate date={t.lastActivityAt} className="w-28 text-right text-xs text-muted-foreground xl:w-auto" />
            </Link>
          ))}
        </div>

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>{data.total.toLocaleString('pt-BR')} chamados · página {filters.page} de {data.pages}</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => apply({ page: filters.page - 1 })}><ChevronLeft className="mr-1 h-4 w-4" /> Anterior</Button>
              <Button variant="outline" size="sm" disabled={filters.page >= data.pages} onClick={() => apply({ page: filters.page + 1 })}>Próxima <ChevronRight className="ml-1 h-4 w-4" /></Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Filter({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (v: string) => void }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-[190px]" aria-label={label}><SelectValue /></SelectTrigger>
      <SelectContent className="max-h-80">{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
    </Select>
  )
}
