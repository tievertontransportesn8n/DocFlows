'use client'

/**
 * Tabela padrão dos relatórios do DocFlows. Todo relatório novo deve usá-la:
 *  - o usuário move as colunas (arrastando ou com Alt + setas) e a ordem fica salva no navegador;
 *  - o cabeçalho fica fixo enquanto a tabela rola;
 *  - cada coluna ordena (clique no título) e pesquisa (campo logo abaixo do título);
 *  - agrupamento opcional, com grupos que expandem e recolhem.
 */
import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, GripVertical, Columns3, ListFilter, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'

export type Column<T> = {
  id: string
  label: string
  right?: boolean
  /** Valor usado para ordenar. */
  value: (row: T) => string | number | null
  /** Texto exibido e pesquisado. Padrão: o próprio valor. */
  text?: (row: T) => string
  /** Conteúdo da célula, quando precisa de mais que texto. */
  cell?: (row: T) => ReactNode
  /** Total da coluna (por grupo e geral). */
  total?: (rows: T[]) => ReactNode
  hidden?: boolean
}

type Props<T> = {
  /** Identifica o relatório para guardar a ordem das colunas. */
  storageKey: string
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  rowLabel?: (row: T) => string
  onRowClick?: (row: T) => void
  /** Agrupamento opcional: cada grupo abre e fecha. */
  group?: { of: (row: T) => string; label: (key: string, rows: T[]) => ReactNode; summary?: (rows: T[]) => ReactNode }
  totalLabel?: string
  /** Avisa quais linhas ficaram após os filtros do cabeçalho (para indicadores externos). */
  onVisibleRows?: (rows: T[]) => void
  emptyText?: string
  /** Altura máxima no computador. Padrão: ocupa a altura que sobra na janela, acompanhando o monitor. */
  maxHeight?: string
}

/** true em telas de celular (menos de 768 px). */
function useIsMobile() {
  const [mobile, setMobile] = useState(false)
  useEffect(() => {
    const q = window.matchMedia('(max-width: 767px)')
    const on = () => setMobile(q.matches)
    on()
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return mobile
}

/** Altura útil da janela: a tabela se ajusta ao tamanho e à proporção do monitor (inclusive ao girar ou redimensionar). */
function useViewportHeight() {
  const [h, setH] = useState(800)
  useEffect(() => {
    const on = () => setH(window.innerHeight)
    on()
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on) }
  }, [])
  return h
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' })

function compare(a: string | number | null, b: string | number | null) {
  if (a === null || a === '') return b === null || b === '' ? 0 : 1 // vazios sempre no fim
  if (b === null || b === '') return -1
  return typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b))
}

function useColumnOrder(storageKey: string, ids: string[]) {
  const key = `docflows:report-columns:${storageKey}`
  const [saved, setSaved] = useState<string[]>([])
  useEffect(() => {
    try { setSaved(JSON.parse(localStorage.getItem(key) ?? '[]')) } catch { setSaved([]) }
  }, [key])
  // Colunas que não estão mais no relatório saem; colunas novas entram no fim
  const order = useMemo(() => [...saved.filter((id) => ids.includes(id)), ...ids.filter((id) => !saved.includes(id))], [saved, ids])
  const update = (next: string[]) => {
    setSaved(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* sem armazenamento: vale só nesta sessão */ }
  }
  const reset = () => { setSaved([]); try { localStorage.removeItem(key) } catch { /* ignora */ } }
  return { order, update, reset, customized: saved.length > 0 }
}

/** Colunas que o usuário ocultou; ficam salvas no navegador, por relatório. */
function useHiddenColumns(storageKey: string) {
  const key = `docflows:report-hidden:${storageKey}`
  const [hidden, setHidden] = useState<string[]>([])
  useEffect(() => {
    try { setHidden(JSON.parse(localStorage.getItem(key) ?? '[]')) } catch { setHidden([]) }
  }, [key])
  const save = (next: string[]) => {
    setHidden(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* vale só nesta sessão */ }
  }
  return { hidden, save }
}

export function ReportTable<T>({ storageKey, columns, rows, rowKey, rowLabel, onRowClick, group, totalLabel, onVisibleRows, emptyText = 'Nenhum registro.', maxHeight }: Props<T>) {
  const mobile = useIsMobile()
  const viewport = useViewportHeight()
  const [showFilters, setShowFilters] = useState(false)
  const byId = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns])
  const { order, update, reset, customized } = useColumnOrder(storageKey, columns.map((c) => c.id))
  const { hidden: userHidden, save: saveHidden } = useHiddenColumns(storageKey)
  const available = useMemo(() => order.map((id) => byId.get(id)!).filter((c) => c && !c.hidden), [order, byId])
  const cols = useMemo(() => available.filter((c) => !userHidden.includes(c.id)), [available, userHidden])
  function toggleColumn(id: string, show: boolean) {
    const next = show ? userHidden.filter((x) => x !== id) : [...userHidden, id]
    if (available.every((c) => next.includes(c.id))) return // sempre fica ao menos uma coluna
    saveHidden(next)
  }
  const columnsMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={userHidden.length ? 'default' : 'outline'} size="sm" className="h-8" aria-label="Escolher colunas visíveis">
          <Columns3 className="mr-1.5 h-3.5 w-3.5" /> Colunas{userHidden.length ? ` (${available.length - userHidden.length}/${available.length})` : ''}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-56 overflow-y-auto">
        <DropdownMenuLabel>Colunas visíveis</DropdownMenuLabel>
        {available.map((c) => (
          <DropdownMenuCheckboxItem key={c.id} checked={!userHidden.includes(c.id)} onSelect={(e) => e.preventDefault()} onCheckedChange={(v) => toggleColumn(c.id, v === true)}>
            {c.label}
          </DropdownMenuCheckboxItem>
        ))}
        {userHidden.length > 0 && <Button variant="ghost" size="sm" className="mt-1 w-full" onClick={() => saveHidden([])}>Mostrar todas</Button>}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const [filters, setFilters] = useState<Record<string, string>>({})
  const [sort, setSort] = useState<{ id: string; dir: 'asc' | 'desc' } | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const [dragging, setDragging] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)

  const text = (c: Column<T>, r: T) => (c.text ? c.text(r) : String(c.value(r) ?? ''))
  const activeFilters = Object.entries(filters).filter(([id, v]) => v.trim() && cols.some((c) => c.id === id))

  const filtered = useMemo(() => {
    if (!activeFilters.length) return rows
    return rows.filter((r) => activeFilters.every(([id, v]) => norm(text(byId.get(id)!, r)).includes(norm(v.trim()))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, filters, byId])

  const sortRows = useMemo(() => {
    const col = sort && byId.get(sort.id)
    if (!col || !sort) return (list: T[]) => list
    const sign = sort.dir === 'asc' ? 1 : -1
    return (list: T[]) => [...list].sort((a, b) => {
      const av = col.value(a), bv = col.value(b)
      const empty = av === null || av === ''
      const bEmpty = bv === null || bv === ''
      return empty || bEmpty ? compare(av, bv) : sign * compare(av, bv)
    })
  }, [sort, byId])
  const sorted = useMemo(() => sortRows(filtered), [filtered, sortRows])

  useEffect(() => { onVisibleRows?.(sorted) }, [sorted]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    if (!group) return null
    const map = new Map<string, T[]>()
    // A ordem dos grupos é a original; a ordenação vale dentro de cada grupo
    for (const r of filtered) {
      const k = group.of(r)
      map.set(k, [...(map.get(k) ?? []), r])
    }
    return [...map.entries()].map(([k, list]) => [k, sortRows(list)] as [string, T[]])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtered, sortRows, group?.of])

  function move(id: string, to: string) {
    if (id === to) return
    const next = order.filter((x) => x !== id)
    next.splice(next.indexOf(to) + (order.indexOf(id) < order.indexOf(to) ? 1 : 0), 0, id)
    update(next)
  }
  function nudge(id: string, delta: number) {
    const i = order.indexOf(id), j = i + delta
    if (j < 0 || j >= order.length) return
    const next = [...order]
    ;[next[i], next[j]] = [next[j], next[i]]
    update(next)
  }
  function toggleSort(id: string) {
    setSort((s) => (s?.id !== id ? { id, dir: 'asc' } : s.dir === 'asc' ? { id, dir: 'desc' } : null))
  }
  function toggleGroup(key: string) {
    setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n })
  }

  const hasTotals = cols.some((c) => c.total)
  // Título do grupo ocupa as colunas até a primeira com total; dali em diante cada total fica na sua coluna
  const firstTotal = cols.findIndex((c) => c.total)
  const lead = firstTotal < 0 ? Math.max(1, cols.length) : Math.max(1, firstTotal)
  const forceOpen = activeFilters.length > 0 // com filtro no cabeçalho, os grupos abrem para mostrar o resultado
  const isOpen = (k: string) => forceOpen || open.has(k)

  /** Celular: cada linha vira um cartão; ordenar e filtrar ficam em controles próprios. */
  function mobileView() {
    const [first, ...rest] = cols
    const card = (r: T) => (
      <div
        key={rowKey(r)}
        role={onRowClick ? 'button' : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        aria-label={rowLabel?.(r)}
        className={cn('rounded-lg border bg-card p-3 active:bg-muted/50', onRowClick && 'cursor-pointer')}
        onClick={onRowClick ? () => onRowClick(r) : undefined}
        onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r) } : undefined}
      >
        {first && <p className="mb-2 break-words text-sm font-semibold">{first.label}: {first.cell ? first.cell(r) : text(first, r)}</p>}
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {rest.map((c) => (
            <div key={c.id} className="min-w-0">
              <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{c.label}</dt>
              <dd className="break-words text-xs">{c.cell ? c.cell(r) : text(c, r) || '—'}</dd>
            </div>
          ))}
        </dl>
      </div>
    )
    const totals = (label: string, list: T[], strong?: boolean) => (
      <div className={cn('rounded-lg border bg-muted/50 p-3', strong && 'bg-primary/10')}>
        <p className="mb-2 break-words text-xs font-semibold">{label}</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {cols.filter((c) => c.total).map((c) => (
            <div key={c.id}><dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{c.label}</dt><dd className="text-xs font-semibold tabular-nums">{c.total!(list)}</dd></div>
          ))}
        </dl>
      </div>
    )
    return (
      <div className="space-y-3">
        <div className="flex gap-2">
          <Select value={sort?.id ?? '__none__'} onValueChange={(v) => setSort(v === '__none__' ? null : { id: v, dir: sort?.dir ?? 'asc' })}>
            <SelectTrigger className="h-9 min-w-0 flex-1" aria-label="Ordenar por"><SelectValue placeholder="Ordenar por" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">Sem ordenação</SelectItem>
              {cols.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" disabled={!sort} aria-label={sort?.dir === 'desc' ? 'Ordem decrescente' : 'Ordem crescente'} onClick={() => setSort((s) => (s ? { ...s, dir: s.dir === 'asc' ? 'desc' : 'asc' } : s))}>
            {sort?.dir === 'desc' ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
          </Button>
          {columnsMenu}
          <Button variant={activeFilters.length ? 'default' : 'outline'} size="icon" className="h-9 w-9 shrink-0" aria-label="Filtros das colunas" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
            <ListFilter className="h-4 w-4" />
          </Button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border bg-card p-3">
            {cols.map((c) => (
              <Input key={c.id} value={filters[c.id] ?? ''} placeholder={c.label} aria-label={`Filtrar ${c.label}`} className="h-9 text-xs" onChange={(e) => setFilters((f) => ({ ...f, [c.id]: e.target.value }))} />
            ))}
            <Button variant="ghost" size="sm" className="col-span-2" onClick={() => { setFilters({}); setSort(null) }}><RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Limpar filtros</Button>
          </div>
        )}

        {groups && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="h-8 flex-1" onClick={() => setOpen(new Set(groups.map(([k]) => k)))}><ChevronsUpDown className="mr-1.5 h-3.5 w-3.5" /> Expandir tudo</Button>
            <Button variant="outline" size="sm" className="h-8 flex-1" onClick={() => setOpen(new Set())}><ChevronsDownUp className="mr-1.5 h-3.5 w-3.5" /> Recolher tudo</Button>
          </div>
        )}

        {groups
          ? groups.map(([key, list]) => (
              <div key={key} className="space-y-2">
                <button type="button" aria-expanded={isOpen(key)} className="flex w-full items-start gap-2 rounded-lg border bg-muted/40 p-3 text-left" onClick={() => toggleGroup(key)}>
                  {isOpen(key) ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" />}
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="block break-words text-sm font-semibold">{group!.label(key, list)}</span>
                    {group!.summary?.(list)}
                  </span>
                </button>
                {isOpen(key) && (<>{list.map(card)}{hasTotals && totals(`Total — ${key}`, list)}</>)}
              </div>
            ))
          : sorted.map(card)}

        {sorted.length === 0 && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{emptyText}</p>}
        {hasTotals && sorted.length > 0 && totals(totalLabel ?? 'Total geral', sorted, true)}
      </div>
    )
  }

  function renderRow(r: T) {
    return (
      <tr
        key={rowKey(r)}
        tabIndex={onRowClick ? 0 : undefined}
        aria-label={rowLabel?.(r)}
        className={cn('border-b transition-colors hover:bg-muted/50', onRowClick && 'cursor-pointer')}
        onClick={onRowClick ? () => onRowClick(r) : undefined}
        onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r) } : undefined}
      >
        {cols.map((c) => (
          <td key={c.id} className={cn('whitespace-nowrap px-2 py-2 text-xs', c.right && 'text-right tabular-nums')}>{c.cell ? c.cell(r) : text(c, r)}</td>
        ))}
      </tr>
    )
  }

  function totalsRow(label: string, list: T[], strong?: boolean) {
    const labelAt = cols.findIndex((c) => !c.total) // o rótulo vai na primeira coluna sem total
    return (
      <tr className={cn('border-b bg-muted/50 font-semibold', strong && 'bg-primary/10')}>
        {cols.map((c, i) => (
          <td key={c.id} className={cn('whitespace-nowrap px-2 py-2 text-xs', c.right && 'text-right tabular-nums')}>
            {c.total ? c.total(list) : i === labelAt ? label : ''}
          </td>
        ))}
      </tr>
    )
  }

  if (mobile) return mobileView()

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><GripVertical className="h-3.5 w-3.5" /> Arraste o título para mover a coluna. Clique no título para ordenar.</span>
        <div className="flex flex-wrap gap-2">
          <Button variant={showFilters || activeFilters.length ? 'default' : 'outline'} size="sm" className="h-8" aria-expanded={showFilters} aria-label="Filtros das colunas" onClick={() => setShowFilters((v) => !v)}>
            <ListFilter className="mr-1.5 h-3.5 w-3.5" /> Filtros{activeFilters.length ? ` (${activeFilters.length})` : ''}
          </Button>
          {columnsMenu}
          {groups && (
            <>
              <Button variant="outline" size="sm" className="h-8" onClick={() => setOpen(new Set(groups.map(([k]) => k)))}><ChevronsUpDown className="mr-1.5 h-3.5 w-3.5" /> Expandir tudo</Button>
              <Button variant="outline" size="sm" className="h-8" onClick={() => setOpen(new Set())}><ChevronsDownUp className="mr-1.5 h-3.5 w-3.5" /> Recolher tudo</Button>
            </>
          )}
          {(customized || userHidden.length > 0 || activeFilters.length > 0 || sort) && (
            <Button variant="ghost" size="sm" className="h-8" onClick={() => { reset(); saveHidden([]); setFilters({}); setSort(null) }}><RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Restaurar</Button>
          )}
        </div>
      </div>

      <div className="overflow-auto rounded-xl border bg-card" style={{ maxHeight: maxHeight ?? Math.max(360, viewport - 150) }}>
        <table className="w-full caption-bottom text-sm">
          <thead>
            <tr>
              {cols.map((c) => {
                const active = sort?.id === c.id
                return (
                  <th
                    key={c.id}
                    draggable
                    onDragStart={(e) => { setDragging(c.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id) }}
                    onDragOver={(e) => { if (dragging) { e.preventDefault(); setOver(c.id) } }}
                    onDragLeave={() => setOver((o) => (o === c.id ? null : o))}
                    onDrop={(e) => { e.preventDefault(); if (dragging) move(dragging, c.id); setDragging(null); setOver(null) }}
                    onDragEnd={() => { setDragging(null); setOver(null) }}
                    aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    className={cn(
                      'sticky top-0 z-20 h-9 select-none whitespace-nowrap border-b bg-muted px-2 text-xs font-medium text-muted-foreground',
                      c.right ? 'text-right' : 'text-left',
                      dragging === c.id && 'opacity-40',
                      over === c.id && dragging !== c.id && 'shadow-[inset_2px_0_0_hsl(var(--primary))]',
                    )}
                  >
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Mover coluna ${c.label}. Use Alt e as setas.`}
                        title="Arraste para mover (ou Alt + setas)"
                        className="cursor-grab rounded p-0.5 opacity-50 hover:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
                        onKeyDown={(e) => {
                          if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); nudge(c.id, e.key === 'ArrowLeft' ? -1 : 1) }
                        }}
                      >
                        <GripVertical className="h-3 w-3" />
                      </button>
                      <button type="button" className="inline-flex items-center gap-1 rounded px-0.5 hover:text-foreground" onClick={() => toggleSort(c.id)}>
                        {c.label}
                        {active ? (sort!.dir === 'asc' ? <ArrowUp className="h-3 w-3 text-primary" /> : <ArrowDown className="h-3 w-3 text-primary" />) : <ArrowUpDown className="h-3 w-3 opacity-30" />}
                      </button>
                    </span>
                  </th>
                )
              })}
            </tr>
            {showFilters && <tr>
              {cols.map((c) => (
                <th key={c.id} className="sticky top-9 z-20 border-b bg-muted px-1.5 py-1 font-normal">
                  <div className="relative">
                    <Input
                      value={filters[c.id] ?? ''}
                      placeholder="Filtrar"
                      aria-label={`Filtrar ${c.label}`}
                      className={cn('h-7 min-w-[72px] px-2 pr-6 text-xs', c.right && 'text-right')}
                      onChange={(e) => setFilters((f) => ({ ...f, [c.id]: e.target.value }))}
                    />
                    {filters[c.id] && (
                      <button type="button" aria-label={`Limpar filtro de ${c.label}`} className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => setFilters((f) => ({ ...f, [c.id]: '' }))}>
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </th>
              ))}
            </tr>}
          </thead>
          <tbody>
            {groups
              ? groups.map(([key, list]) => (
                  <Fragment key={key}>
                    <tr className="cursor-pointer border-b bg-muted/30 hover:bg-muted/50" onClick={() => toggleGroup(key)}>
                      <td colSpan={lead} className="px-3 py-2">
                        <button type="button" aria-expanded={isOpen(key)} className="flex w-full items-center gap-2 text-left" onKeyDown={(e) => e.stopPropagation()}>
                          {isOpen(key) ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
                          <span className="text-sm font-semibold">{group!.label(key, list)}</span>
                        </button>
                      </td>
                      {/* Os totais ficam sob a própria coluna, alinhados com as linhas abaixo */}
                      {cols.slice(lead).map((c) => (
                        <td key={c.id} className={cn('whitespace-nowrap px-2 py-2 text-xs font-semibold', c.right && 'text-right tabular-nums')}>{c.total ? c.total(list) : ''}</td>
                      ))}
                    </tr>
                    {isOpen(key) && (
                      <>
                        {list.map(renderRow)}
                        {hasTotals && totalsRow(`Total — ${key}`, list)}
                      </>
                    )}
                  </Fragment>
                ))
              : sorted.map(renderRow)}
            {sorted.length === 0 && (
              <tr><td colSpan={Math.max(1, cols.length)} className="py-10 text-center text-sm text-muted-foreground">{emptyText}</td></tr>
            )}
            {hasTotals && sorted.length > 0 && totalsRow(totalLabel ?? 'Total geral', sorted, true)}
          </tbody>
        </table>
      </div>
    </div>
  )
}
