'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ArrowUpDown, Banknote, ChevronLeft, ChevronRight, FileCheck2, FileX2, Inbox, Plus, Search } from 'lucide-react'
import { Topbar } from '@/components/layout/topbar'
import { useTicketAlerts } from '@/components/tickets/ticket-alerts-provider'
import { Amount, api, PaymentDate, PaymentStatusPill } from '@/components/payments/payment-ui'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { PAYMENT_METHODS, PAYMENT_STATUSES } from '@/lib/payments'

type Item = {
  id: number; method: string; amount: number; status: string; hasInvoice: boolean
  requesterName: string; sectorName: string | null; authorizedBy: string; createdAt: string; updatedAt: string
}
type List = { isAgent: boolean; items: Item[]; total: number; pages: number; byStatus: Record<string, number> }

const ALL = '@all'
const START = { status: 'abertos', method: ALL, q: '', page: 1, size: '5', sort: 'createdAt', dir: 'desc' }
const SIZES = [['5', '5 por página'], ['10', '10 por página'], ['25', '25 por página'], ['50', '50 por página'], ['todas', 'Todas as linhas']]
const OPEN = PAYMENT_STATUSES.filter((s) => !s.final).map((s) => s.value)

/**
 * Páginas mostradas entre Anterior e Próxima: as 7 em volta da atual, saltos de 10 em 10
 * (até 3 antes e 3 depois dessa faixa) e sempre a primeira e a última.
 * Ex.: 30 páginas, na 1 → 1 2 3 4 5 6 7 10 20 30.
 */
export function pageNumbers(current: number, last: number): number[] {
  const WINDOW = 7, JUMPS = 3, STEP = 10
  let start = Math.max(1, current - Math.floor(WINDOW / 2))
  const end = Math.min(last, start + WINDOW - 1)
  start = Math.max(1, end - WINDOW + 1)
  const pages = new Set<number>([1, last])
  for (let p = start; p <= end; p++) pages.add(p)
  const tens = Array.from({ length: Math.floor(last / STEP) }, (_, i) => (i + 1) * STEP)
  tens.filter((p) => p < start).slice(-JUMPS).forEach((p) => pages.add(p))
  tens.filter((p) => p > end).slice(0, JUMPS).forEach((p) => pages.add(p))
  return [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b)
}

const columns = 'xl:grid xl:grid-cols-[minmax(0,1fr)_90px_150px_70px_180px_110px] xl:gap-x-4'

export function PaymentsView({ isAgent }: { isAgent: boolean }) {
  const [filters, setFilters] = useState(START)
  const [search, setSearch] = useState('')
  const [data, setData] = useState<List | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const request = useRef(0)
  const reload = useRef<() => void>(() => {})
  // Avisos de pagamento no sininho: quando chega um novo, a lista se atualiza na hora.
  const { pending: alerts } = useTicketAlerts()
  const alertKey = alerts.filter((a) => a.source === 'payment').map((a) => a.id).join()

  const apply = (patch: Partial<typeof START>) => setFilters((f) => ({ ...f, page: 1, ...patch }))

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
        const result = await api<List>(`/api/payments?${params}`)
        if (current === request.current) { setData(result); setError('') }
      } catch (e: any) {
        if (current === request.current) setError(e.message)
      } finally {
        if (current === request.current) setLoading(false)
      }
    }
    setLoading(true)
    load()
    reload.current = load
    // Pedidos novos aparecem sem trocar de aba: consulta a cada 15 s e ao voltar para a aba do navegador.
    const refresh = () => { if (!document.hidden) load() }
    const timer = setInterval(refresh, 15_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); request.current++ }
  }, [filters])

  useEffect(() => { if (alertKey) reload.current() }, [alertKey])

  const count = (statuses: string[]) => statuses.reduce((sum, s) => sum + (data?.byStatus[s] ?? 0), 0)
  const cards = [
    { status: 'EM_ANALISE', label: 'Em análise' },
    { status: 'AGUARDANDO_INFO', label: 'Aguardando informações' },
    { status: 'AGENDADO', label: 'Agendados' },
    { status: 'PAGO', label: 'Pagos' },
  ]
  const tabs = [
    { value: 'abertos', label: 'Em aberto', count: data ? count(OPEN) : undefined },
    { value: 'finalizados', label: 'Finalizados', count: data ? count(PAYMENT_STATUSES.filter((s) => s.final).map((s) => s.value)) : undefined },
    { value: 'todos', label: 'Todos', count: undefined },
  ]
  const filtered = !!filters.q || filters.status !== 'abertos' || filters.method !== ALL

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1200px] space-y-4 px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><Banknote className="h-6 w-6 text-primary" /> Pagamentos</h1>
            <p className="mt-1 text-sm text-muted-foreground">{isAgent ? 'Todos os pedidos de pagamento da empresa.' : 'Peça pagamentos por PIX ou boleto ao financeiro e acompanhe a situação.'}</p>
          </div>
          <Button asChild size="lg"><Link href="/pagamentos/novo"><Plus className="mr-2 h-4 w-4" /> Novo pedido</Link></Button>
        </div>

        {isAgent && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cards.map((c) => {
              const active = filters.status === c.status
              return (
                <button key={c.status} type="button" aria-pressed={active} onClick={() => apply({ status: active ? 'abertos' : c.status })}
                  className={cn('rounded-xl border bg-card px-4 py-2.5 text-left transition-colors hover:border-primary', active && 'border-primary ring-1 ring-primary')}>
                  <span className="block text-xl font-semibold tabular-nums">{data ? count([c.status]).toLocaleString('pt-BR') : '–'}</span>
                  <span className="text-sm text-muted-foreground">{c.label}</span>
                </button>
              )
            })}
          </div>
        )}

        {/* Abas, busca e filtro na mesma linha, para sobrar altura para a lista. */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1">
          {tabs.map((t) => (
            <Button key={t.value} size="sm" variant={filters.status === t.value ? 'secondary' : 'ghost'} aria-pressed={filters.status === t.value} onClick={() => apply({ status: t.value })}>
              {t.label}{t.count !== undefined && <span className="ml-1.5 text-muted-foreground">{t.count}</span>}
            </Button>
          ))}
          </div>
          <div className="relative min-w-[240px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar pedidos" placeholder={isAgent ? 'Buscar por número, favorecido, chave, solicitante ou observação…' : 'Buscar nos meus pedidos…'} className="pl-10" />
          </div>
          <Select value={filters.method} onValueChange={(method) => apply({ method })}>
            <SelectTrigger className="w-[170px]" aria-label="Forma de pagamento"><SelectValue /></SelectTrigger>
            <SelectContent>{[[ALL, 'PIX e boleto'], ...PAYMENT_METHODS.map((m) => [m.value, m.label])].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
          {filtered && <Button variant="ghost" onClick={() => { setSearch(''); setFilters((f) => ({ ...START, size: f.size, sort: f.sort, dir: f.dir })) }}>Limpar</Button>}
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        <div className="overflow-clip rounded-xl border bg-card" aria-busy={loading}>
          {!!data?.items.length && (
            <div className={cn('sticky top-[45px] z-20 hidden border-b bg-muted px-4 py-2.5 text-xs font-semibold text-muted-foreground', columns)}>
              <span>Solicitante</span>
              <SortHeader label="Forma" column="method" filters={filters} onSort={apply} />
              <span className="text-right">Valor</span>
              <span className="text-center">Nota</span>
              <SortHeader label="Situação" column="status" filters={filters} onSort={apply} className="justify-center" />
              <SortHeader label="Aberto em" column="createdAt" filters={filters} onSort={apply} className="justify-end" />
            </div>
          )}
          {!data && !error && Array.from({ length: 5 }, (_, i) => <div key={i} className="border-b px-4 py-2.5 last:border-0"><Skeleton className="h-5 w-1/2" /><Skeleton className="mt-2 h-4 w-1/3" /></div>)}
          {data?.items.length === 0 && (
            <div className="flex flex-col items-center gap-2 p-12 text-center">
              <Inbox className="h-8 w-8 text-muted-foreground" />
              <p className="font-medium">{filtered ? 'Nenhum pedido encontrado' : 'Nenhum pedido em aberto'}</p>
              <p className="text-sm text-muted-foreground">{filtered ? 'Tente mudar a busca ou os filtros.' : 'Quando precisar de um pagamento, é só abrir um pedido.'}</p>
            </div>
          )}
          {data?.items.map((p) => (
            <Link key={p.id} href={`/pagamentos/${p.id}`} className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 transition-colors last:border-0 hover:bg-muted/60', columns, loading && 'opacity-60')}>
              <div className="min-w-0 flex-1 basis-64">
                <p className="truncate font-medium" title={p.requesterName}>{p.requesterName}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {[`#${p.id}`, p.sectorName, `Autorizado por ${p.authorizedBy}`].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className="text-sm text-muted-foreground">{p.method === 'BOLETO' ? 'Boleto' : 'PIX'}</span>
              <Amount value={p.amount} className="text-sm font-medium xl:text-right" />
              <span className="flex xl:justify-center" title={p.hasInvoice ? 'Tem nota fiscal' : 'Sem nota fiscal'}>
                {p.hasInvoice
                  ? <FileCheck2 role="img" aria-label="Tem nota fiscal" className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  : <FileX2 role="img" aria-label="Sem nota fiscal" className="h-5 w-5 text-muted-foreground" />}
              </span>
              <span className="flex min-w-0 xl:justify-center"><PaymentStatusPill value={p.status} /></span>
              <PaymentDate date={p.createdAt} className="w-28 text-right text-xs text-muted-foreground xl:w-auto" />
            </Link>
          ))}
        </div>

        {data && data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
            <span>
              {data.total.toLocaleString('pt-BR')} {data.total === 1 ? 'pedido' : 'pedidos'}
              {data.pages > 1 && ` · página ${filters.page} de ${data.pages}`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filters.size} onValueChange={(size) => apply({ size })}>
                <SelectTrigger className="h-9 w-[160px]" aria-label="Linhas por página"><SelectValue /></SelectTrigger>
                <SelectContent>{SIZES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
              </Select>
              {data.pages > 1 && <>
                <nav aria-label="Páginas" className="flex flex-wrap items-center gap-1">
                <Button variant="outline" size="sm" disabled={filters.page <= 1} onClick={() => apply({ page: filters.page - 1 })}><ChevronLeft className="mr-1 h-4 w-4" /> Anterior</Button>
                {pageNumbers(filters.page, data.pages).map((p) => (
                  <Button key={p} size="sm" variant={p === filters.page ? 'default' : 'ghost'} className="min-w-9 px-2 tabular-nums"
                    aria-current={p === filters.page ? 'page' : undefined} aria-label={`Página ${p}`} onClick={() => apply({ page: p })}>
                    {p}
                  </Button>
                ))}
                <Button variant="outline" size="sm" disabled={filters.page >= data.pages} onClick={() => apply({ page: filters.page + 1 })}>Próxima <ChevronRight className="ml-1 h-4 w-4" /></Button>
                </nav>
              </>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/** Título de coluna que ordena a lista: o 1º clique ordena (data: mais recentes primeiro), o 2º inverte. */
function SortHeader({ label, column, filters, onSort, className }: {
  label: string; column: string; filters: { sort: string; dir: string }; onSort: (patch: { sort: string; dir: string }) => void; className?: string
}) {
  const active = filters.sort === column
  const firstDir = column === 'createdAt' ? 'desc' : 'asc'
  const next = active ? (filters.dir === 'asc' ? 'desc' : 'asc') : firstDir
  const Icon = !active ? ArrowUpDown : filters.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <span role="columnheader" aria-sort={active ? (filters.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={cn('flex', className)}>
      <button type="button" onClick={() => onSort({ sort: column, dir: next })} title={`Ordenar por ${label.toLowerCase()}`}
        className={cn('-mx-1 inline-flex items-center gap-1 rounded px-1 transition-colors hover:text-foreground', active && 'text-foreground')}>
        {label}<Icon aria-hidden className={cn('h-3.5 w-3.5', !active && 'opacity-50')} />
      </button>
    </span>
  )
}
