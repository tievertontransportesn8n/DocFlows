'use client'

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Loader2, RefreshCw, Search, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import { RefreshInfo, type RefreshMeta } from '@/components/reports/refresh-info'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ManifestosDashboard } from '@/components/reports/manifestos-dashboard'
import { ReportTable, type Column } from '@/components/reports/report-table'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  ML_ALERT, fmt, fmtDate, fmtPct, groupManifests, totalsOf,
  type CtrcDetail, type Manifest,
} from '@/lib/reports/manifestos'

const ALL = '__all__'
const DAY_MS = 86_400_000

const pad = (n: number) => String(n).padStart(2, '0')
const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS)

const PERIODS = {
  today: () => ({ from: isoLocal(new Date()), to: isoLocal(new Date()) }),
  yesterday: () => ({ from: isoLocal(daysAgo(1)), to: isoLocal(daysAgo(1)) }),
  week: () => {
    const now = new Date()
    const monday = new Date(now.getTime() - ((now.getDay() + 6) % 7) * DAY_MS)
    return { from: isoLocal(monday), to: isoLocal(new Date(monday.getTime() + 6 * DAY_MS)) }
  },
  month31: () => ({ from: isoLocal(daysAgo(30)), to: isoLocal(new Date()) }),
}

const SOFT = {
  good: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  bad: 'bg-red-500/10 text-red-500 dark:text-red-400',
}

function Alert({ title }: { title: string }) {
  return (
    <span title={title} className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full', SOFT.bad)}>
      <TriangleAlert className="h-3 w-3" />
    </span>
  )
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="min-w-0 rounded-xl border bg-card px-3 py-2.5 sm:px-4 sm:py-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn('font-display text-lg font-semibold leading-tight sm:text-xl', tone === 'good' && 'text-emerald-600 dark:text-emerald-400', tone === 'bad' && 'text-red-500 dark:text-red-400')}>{value}</p>
    </div>
  )
}

const marginTone = (v: number) => (v <= ML_ALERT ? 'bad' : v >= 15 ? 'good' : undefined)
const mlTone = (v: number) => (v <= ML_ALERT ? 'bad' : v >= 10 ? 'good' : undefined)

export function ManifestosReport({ reportId, title, sector }: { reportId: number; title: string; sector: string }) {
  const [period, setPeriod] = useState(PERIODS.month31)
  const [applied, setApplied] = useState(period)
  const [rows, setRows] = useState<Record<string, unknown>[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const [rep, setRep] = useState(ALL)
  const [tp, setTp] = useState(ALL)
  const [mlMax, setMlMax] = useState('')
  const [onlyIssues, setOnlyIssues] = useState(false)
  const [taxes, setTaxes] = useState(false)
  const [open, setOpen] = useState<Manifest | null>(null)
  const [view, setView] = useState<'dashboard' | 'details'>('dashboard')

  const [meta, setMeta] = useState<RefreshMeta | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const samePeriod = period.from === applied.from && period.to === applied.to

  /** refresh = consulta o banco de novo (conta no limite do dia); sem ele, lê os dados guardados. */
  const load = useCallback(async (p: { from: string; to: string }, refresh = false) => {
    setLoading(true)
    setError('')
    const res = await fetch(`/api/reports/${reportId}/data?from=${p.from}&to=${p.to}${refresh ? '&refresh=1' : ''}`).catch(() => null)
    const body = await res?.json().catch(() => null)
    if (body?.meta) setMeta(body.meta)
    if (res?.ok) {
      setRows(body.rows)
      setApplied(p)
      setNotice(body.notice ?? null)
    } else {
      setError(body?.error ?? 'Não foi possível carregar o relatório.')
    }
    setLoading(false)
  }, [reportId])
  useEffect(() => { void load(PERIODS.month31()) }, [load])

  function choose(next: { from: string; to: string }) {
    setPeriod(next)
    void load(next)
  }

  const groups = useMemo(() => groupManifests(rows ?? []), [rows])
  const tpOptions = useMemo(() => [...new Set(groups.flatMap((g) => g.manifests.map((m) => m.tp)).filter(Boolean))].sort(), [groups])

  // Filtros de cima (representante, TP, ML, inconsistências); os do cabeçalho da tabela vêm depois
  const base: Manifest[] = useMemo(() => {
    const limit = mlMax.trim() === '' ? null : Number(mlMax.replace(',', '.'))
    return groups.flatMap((g) => g.manifests).filter((m) =>
      (rep === ALL || m.repKey === rep) &&
      (tp === ALL || m.tp === tp) &&
      (!onlyIssues || m.inconsistent) &&
      (limit === null || Number.isNaN(limit) || m.ml <= limit))
  }, [groups, rep, tp, mlMax, onlyIssues])
  const [shown, setShown] = useState<Manifest[] | null>(null)
  const all = useMemo(() => totalsOf(shown ?? base), [shown, base])
  const columns = useMemo(() => manifestColumns(taxes), [taxes])

  return (
    <div className="mx-auto w-full max-w-[2200px] space-y-4 p-3 sm:space-y-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
          <p className="text-sm text-muted-foreground">{sector} · período de {fmtDate(applied.from)} a {fmtDate(applied.to)}</p>
        </div>
        <div className="grid w-full grid-cols-2 items-end gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <div className="space-y-1">
            <Label htmlFor="rp-from" className="text-xs">De</Label>
            <Input id="rp-from" type="date" value={period.from} max={period.to} className="h-9 w-full sm:w-40" onChange={(e) => setPeriod({ ...period, from: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rp-to" className="text-xs">Até</Label>
            <Input id="rp-to" type="date" value={period.to} min={period.from} className="h-9 w-full sm:w-40" onChange={(e) => setPeriod({ ...period, to: e.target.value })} />
          </div>
          <Button size="sm" className="col-span-2 h-9 sm:col-span-1" disabled={loading || !period.from || !period.to || (samePeriod && !!meta && meta.manualLeft <= 0)} onClick={() => void load(period, samePeriod)}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} {samePeriod ? 'Atualizar dados' : 'Consultar'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Button variant="outline" size="sm" disabled={loading} onClick={() => choose(PERIODS.today())}>Hoje</Button>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => choose(PERIODS.yesterday())}>Ontem</Button>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => choose(PERIODS.week())}>Esta semana</Button>
        <Button variant="outline" size="sm" disabled={loading} onClick={() => choose(PERIODS.month31())}>Últimos 31 dias</Button>
      </div>

      <RefreshInfo meta={meta} notice={notice} />

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500 dark:text-red-400">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> <span className="break-words">{error}</span>
        </div>
      )}

      {rows && view === 'dashboard' && (
        <ManifestosDashboard
          manifests={groups.flatMap((g) => g.manifests)}
          periodLabel={`${fmtDate(applied.from)} a ${fmtDate(applied.to)}`}
          onDetails={() => setView('details')}
        />
      )}

      {rows && view === 'details' && (
        <>
          <div>
            <Button variant="outline" size="sm" onClick={() => setView('dashboard')}><ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao dashboard</Button>
          </div>
          <Card className="grid grid-cols-2 items-end gap-3 p-3 sm:flex sm:flex-wrap sm:gap-4 sm:p-4">
            <div className="col-span-2 space-y-1.5 sm:col-span-1">
              <Label className="text-xs">Representante</Label>
              <Select value={rep} onValueChange={setRep}>
                <SelectTrigger className="h-9 w-full sm:w-72"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  {groups.map((g) => <SelectItem key={g.key} value={g.key}>{g.key}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">TP</Label>
              <Select value={tp} onValueChange={setTp}>
                <SelectTrigger className="h-9 w-full sm:w-28"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Todos</SelectItem>
                  {tpOptions.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rp-ml" className="text-xs">ML máx (%)</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="rp-ml" inputMode="decimal" placeholder="Ex.: 2" value={mlMax} className="h-9 w-full pl-8 sm:w-28" onChange={(e) => setMlMax(e.target.value)} />
              </div>
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm"><Switch checked={onlyIssues} onCheckedChange={setOnlyIssues} /> Só inconsistências</label>
            <label className="flex items-center gap-2 pb-2 text-sm"><Switch checked={taxes} onCheckedChange={setTaxes} /> Impostos</label>
          </Card>

          <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4 2xl:grid-cols-8">
            <Kpi label="Manifestos" value={String(all.count)} />
            <Kpi label="Peso (kg)" value={fmt(all.weight, 0)} />
            <Kpi label="Vlr CTRC" value={fmt(all.total)} />
            <Kpi label="Frete/Ton Emp" value={fmt(all.perTonCompany, 1)} />
            <Kpi label="Vlr Frete" value={fmt(all.freight)} />
            <Kpi label="Lucro" value={fmt(all.profit)} />
            <Kpi label="Margem" value={fmtPct(all.margin)} tone={all.count ? marginTone(all.margin) : undefined} />
            <Kpi label="ML" value={fmtPct(all.ml)} tone={all.count ? mlTone(all.ml) : undefined} />
          </div>

          <ReportTable
            storageKey="manifestos-representante"
            columns={columns}
            rows={base}
            rowKey={(m) => m.key}
            rowLabel={(m) => `Manifesto ${m.number}`}
            onRowClick={setOpen}
            onVisibleRows={setShown}
            emptyText={rows.length ? 'Nenhum manifesto com esses filtros.' : 'Nenhum manifesto no período.'}
            totalLabel="Total geral do relatório"
            group={{
              of: (m) => m.repKey,
              label: (key, list) => <>{key} <Badge variant="secondary" className="ml-2">{list.length} manifesto(s)</Badge></>,
              summary: (list) => {
                const t = totalsOf(list)
                return (
                  <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>Peso <b className="font-medium text-foreground">{fmt(t.weight, 0)}</b></span>
                    <span>Vlr CTRC <b className="font-medium text-foreground">{fmt(t.total)}</b></span>
                    <span>Lucro <b className="font-medium text-foreground">{fmt(t.profit)}</b></span>
                    <span>Margem <b className={cn('font-medium', marginTone(t.margin) === 'bad' ? 'text-red-500 dark:text-red-400' : 'text-foreground')}>{fmtPct(t.margin)}</b></span>
                    <span>ML <b className={cn('font-medium', mlTone(t.ml) === 'bad' ? 'text-red-500 dark:text-red-400' : 'text-foreground')}>{fmtPct(t.ml)}</b></span>
                  </span>
                )
              },
            }}
          />
          <p className="text-xs text-muted-foreground">Clique em um manifesto para ver os CTRCs e as observações.</p>
        </>
      )}

      {!rows && loading && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed p-12 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Consultando o banco de dados...
        </div>
      )}

      <ManifestDialog m={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function Head({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return <TableHead className={cn('h-9 whitespace-nowrap px-2 text-xs', right && 'text-right')}>{children}</TableHead>
}

function Cell({ children, right, className }: { children?: React.ReactNode; right?: boolean; className?: string }) {
  return <TableCell className={cn('whitespace-nowrap px-2 py-2 text-xs', right && 'text-right tabular-nums', className)}>{children}</TableCell>
}

/** Colunas do relatório. O usuário pode mover, ordenar e pesquisar cada uma (ver report-table). */
function manifestColumns(taxes: boolean): Column<Manifest>[] {
  const num = (v: number, d: 0 | 1 | 2 = 2) => fmt(v, d)
  const reasons = (m: Manifest) => [m.belowAverage && 'Margem abaixo da média do representante', m.icmsAlert && 'Alíquota de ICMS divergente'].filter(Boolean).join(' | ')
  return [
    { id: 'number', label: 'Manifesto', value: (m) => Number(m.number) || m.number, text: (m) => m.number, cell: (m) => <span className="font-medium">{m.number}</span> },
    { id: 'date', label: 'Data', value: (m) => m.date, text: (m) => fmtDate(m.date) },
    { id: 'plate', label: 'Veículo', value: (m) => m.plate },
    { id: 'tp', label: 'TP', value: (m) => m.tp },
    { id: 'driver', label: 'Motorista', value: (m) => m.driver, cell: (m) => <span className="block max-w-[180px] truncate" title={m.driver}>{m.driver}</span> },
    { id: 'origin', label: 'Origem', value: (m) => m.origin },
    { id: 'destination', label: 'Destino', value: (m) => m.destination },
    { id: 'weight', label: 'Peso', right: true, value: (m) => m.weight, text: (m) => num(m.weight), total: (l) => num(totalsOf(l).weight) },
    { id: 'total', label: 'Vlr CTRC', right: true, value: (m) => m.total, text: (m) => num(m.total), total: (l) => num(totalsOf(l).total) },
    { id: 'perTonCompany', label: 'Frete/Ton Emp', right: true, value: (m) => m.perTonCompany, text: (m) => num(m.perTonCompany, 1), total: (l) => num(totalsOf(l).perTonCompany, 1) },
    { id: 'freight', label: 'Vlr Frete', right: true, value: (m) => m.freight, text: (m) => num(m.freight), total: (l) => num(totalsOf(l).freight) },
    { id: 'perTonFreight', label: 'Fr/Ton', right: true, value: (m) => m.perTonFreight, text: (m) => num(m.perTonFreight, 1), total: (l) => num(totalsOf(l).perTonFreight, 1) },
    { id: 'toll', label: 'Pedágio', right: true, value: (m) => m.toll, text: (m) => num(m.toll), total: (l) => num(totalsOf(l).toll) },
    { id: 'tollResp', label: 'Resp', value: (m) => m.tollResp },
    { id: 'extraCost', label: 'C.E', value: (m) => (m.extraCost ? 'S' : ''), text: (m) => (m.extraCost ? 'S' : '') },
    { id: 'profit', label: 'Lucro', right: true, value: (m) => m.profit, text: (m) => num(m.profit), total: (l) => num(totalsOf(l).profit) },
    {
      id: 'margin', label: '%', right: true, value: (m) => m.margin, text: (m) => fmtPct(m.margin),
      cell: (m) => <span className="inline-flex items-center justify-end gap-1.5">{fmtPct(m.margin)} {m.inconsistent && <Alert title={reasons(m)} />}</span>,
      total: (l) => fmtPct(totalsOf(l).margin),
    },
    {
      id: 'ml', label: 'ML', right: true, value: (m) => m.ml, text: (m) => fmtPct(m.ml, 2),
      cell: (m) => <span className={cn(m.ml <= ML_ALERT && cn('rounded px-1.5 py-0.5 font-medium', SOFT.bad))}>{fmtPct(m.ml, 2)}</span>,
      total: (l) => fmtPct(totalsOf(l).ml),
    },
    { id: 'pis', label: 'PIS', right: true, hidden: !taxes, value: (m) => m.pis, text: (m) => num(m.pis), total: (l) => num(totalsOf(l).pis) },
    { id: 'cofins', label: 'COFINS', right: true, hidden: !taxes, value: (m) => m.cofins, text: (m) => num(m.cofins), total: (l) => num(totalsOf(l).cofins) },
    { id: 'icms', label: 'ICMS', right: true, hidden: !taxes, value: (m) => m.icms, text: (m) => num(m.icms), total: (l) => num(totalsOf(l).icms) },
    {
      id: 'icmsPerc', label: 'Alíq%', right: true, hidden: !taxes, value: (m) => m.icmsPerc, text: (m) => fmtPct(m.icmsPerc),
      cell: (m) => <span className="inline-flex items-center justify-end gap-1.5">{fmtPct(m.icmsPerc)} {m.icmsAlert && <Alert title={`Esperado: ${m.icmsExpected ?? 'N/D'}%`} />}</span>,
    },
  ]
}

function ManifestDialog({ m, onClose }: { m: Manifest | null; onClose: () => void }) {
  return (
    <Dialog open={!!m} onOpenChange={(v) => { if (!v) onClose() }}>
      {m && (
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Manifesto {m.number}</DialogTitle>
            <DialogDescription>
              {fmtDate(m.date)} · {m.plate} · {m.driver} · {m.origin} → {m.destination}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Kpi label="Vlr CTRC" value={fmt(m.total)} />
            <Kpi label="Vlr Frete" value={fmt(m.freight)} />
            <Kpi label="Lucro" value={fmt(m.profit)} />
            <Kpi label="ML" value={fmtPct(m.ml, 2)} tone={mlTone(m.ml)} />
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <Head>CTRC</Head><Head>Remetente</Head><Head>Origem</Head><Head>Destinatário</Head><Head>Destino</Head>
                  <Head right>Vlr Merc.</Head><Head right>Vlr CTRC</Head><Head right>Peso</Head><Head right>Vlr/Ton</Head>
                  <Head right>PIS</Head><Head right>COFINS</Head><Head right>ICMS</Head><Head right>Alíq%</Head>
                </TableRow>
              </TableHeader>
              <TableBody>
                {m.details.map((d: CtrcDetail, i) => (
                  <TableRow key={`${d.ctrc}-${i}`}>
                    <Cell>{d.ctrc}</Cell>
                    <Cell className="max-w-[200px] truncate">{d.sender}</Cell>
                    <Cell>{d.origin}</Cell>
                    <Cell className="max-w-[200px] truncate">{d.recipient}</Cell>
                    <Cell>{d.destination}</Cell>
                    <Cell right>{fmt(d.goods)}</Cell>
                    <Cell right>{fmt(d.total)}</Cell>
                    <Cell right>{fmt(d.weight)}</Cell>
                    <Cell right>{fmt(d.perTon)}</Cell>
                    <Cell right>{fmt(d.pis)}</Cell>
                    <Cell right>{fmt(d.cofins)}</Cell>
                    <Cell right>{fmt(d.icms)}</Cell>
                    <Cell right>
                      <span className="inline-flex items-center justify-end gap-1.5">
                        {d.icmsPerc === null ? '' : fmtPct(d.icmsPerc)} {d.icmsAlert && <Alert title={`Esperado: ${d.icmsExpected ?? 'N/D'}%`} />}
                      </span>
                    </Cell>
                  </TableRow>
                ))}
                {m.details.length === 0 && (
                  <TableRow><TableCell colSpan={13} className="py-6 text-center text-sm text-muted-foreground">Sem CTRCs neste manifesto.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="rounded-lg border bg-muted/30 p-3 text-sm">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Observações</p>
            <p className="whitespace-pre-wrap break-words">{m.notes || 'Sem observações.'}</p>
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
