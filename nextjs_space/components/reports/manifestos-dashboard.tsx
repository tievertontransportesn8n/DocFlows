'use client'

import { useMemo } from 'react'
import { AlertTriangle, ArrowRight, Boxes, Percent, TrendingUp, Users, Wallet, Weight } from 'lucide-react'
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ML_ALERT, fmt, fmtDate, fmtPct, totalsOf, type Manifest } from '@/lib/reports/manifestos'

const GOOD = '#10b981'
const BAD = '#ef4444'
const PRIMARY = 'hsl(var(--chart-1))'
const PALETTE = ['#f5a70a', '#3b82f6', '#10b981', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#64748b']

const money = (v: number) => `R$ ${fmt(v)}`
const short = (v: number) =>
  Math.abs(v) >= 1_000_000 ? `${fmt(v / 1_000_000, 1)} mi` : Math.abs(v) >= 1000 ? `${fmt(v / 1000, 0)} mil` : fmt(v, 0)
const repName = (key: string) => key.replace(/^\d+\s*-\s*/, '')

function Kpi({ icon: Icon, label, value, hint, tone }: {
  icon: React.ElementType; label: string; value: string; hint?: string; tone?: 'good' | 'bad'
}) {
  return (
    <Card className="min-w-0 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary',
          tone === 'good' && 'bg-emerald-500/10 text-emerald-500', tone === 'bad' && 'bg-red-500/10 text-red-500')}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className={cn('mt-1 truncate font-display text-xl font-semibold sm:text-2xl',
        tone === 'good' && 'text-emerald-600 dark:text-emerald-400', tone === 'bad' && 'text-red-500 dark:text-red-400')}>{value}</p>
      {hint && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
    </Card>
  )
}

function Panel({ title, subtitle, children, className }: { title: string; subtitle?: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={cn('min-w-0 p-3 sm:p-4', className)}>
      <h3 className="font-display text-sm font-semibold">{title}</h3>
      {subtitle && <p className="mb-2 text-xs text-muted-foreground">{subtitle}</p>}
      <div className={subtitle ? '' : 'mt-2'}>{children}</div>
    </Card>
  )
}

const tooltipStyle = {
  contentStyle: { background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8, fontSize: 12 },
  labelStyle: { color: 'hsl(var(--foreground))', fontWeight: 600 },
  itemStyle: { color: 'hsl(var(--foreground))' },
}

export function ManifestosDashboard({ manifests, periodLabel, onDetails }: {
  manifests: Manifest[]; periodLabel: string; onDetails: () => void
}) {
  const t = useMemo(() => totalsOf(manifests), [manifests])

  const byRep = useMemo(() => {
    const map = new Map<string, Manifest[]>()
    for (const m of manifests) map.set(m.repKey, [...(map.get(m.repKey) ?? []), m])
    return [...map.entries()].map(([key, list]) => ({ key, name: repName(key), ...totalsOf(list) }))
  }, [manifests])

  const topProfit = useMemo(() => [...byRep].sort((a, b) => b.profit - a.profit).slice(0, 8), [byRep])
  const lowMl = useMemo(() => [...byRep].filter((r) => r.count > 0).sort((a, b) => a.ml - b.ml).slice(0, 8), [byRep])

  const daily = useMemo(() => {
    const map = new Map<string, { date: string; profit: number; total: number; count: number }>()
    for (const m of manifests) {
      const d = map.get(m.date) ?? { date: m.date, profit: 0, total: 0, count: 0 }
      d.profit += m.profit; d.total += m.total; d.count += 1
      map.set(m.date, d)
    }
    return [...map.values()].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ ...d, label: fmtDate(d.date).slice(0, 5) }))
  }, [manifests])

  const byTp = useMemo(() => {
    const map = new Map<string, number>()
    for (const m of manifests) map.set(m.tp || 'Sem TP', (map.get(m.tp || 'Sem TP') ?? 0) + 1)
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [manifests])

  const attention = useMemo(
    () => manifests.filter((m) => m.ml <= ML_ALERT).sort((a, b) => a.ml - b.ml).slice(0, 6), [manifests])
  const lowCount = useMemo(() => manifests.filter((m) => m.ml <= ML_ALERT).length, [manifests])
  const issues = useMemo(() => manifests.filter((m) => m.inconsistent).length, [manifests])

  if (!manifests.length) {
    return (
      <Card className="flex flex-col items-center gap-3 p-10 text-center">
        <p className="text-sm text-muted-foreground">Nenhum manifesto no período de {periodLabel}.</p>
        <Button variant="outline" size="sm" onClick={onDetails}>Ver detalhes</Button>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Visão geral do período de {periodLabel}</p>
        <Button size="sm" onClick={onDetails}>Ver detalhes <ArrowRight className="ml-2 h-4 w-4" /></Button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <Kpi icon={Boxes} label="Manifestos" value={String(t.count)} hint={`${byRep.length} representante(s)`} />
        <Kpi icon={Wallet} label="Vlr CTRC" value={money(t.total)} hint={`Frete ${money(t.freight)}`} />
        <Kpi icon={TrendingUp} label="Lucro" value={money(t.profit)} hint={`Margem ${fmtPct(t.margin)}`} tone={t.profit < 0 ? 'bad' : undefined} />
        <Kpi icon={Percent} label="ML" value={fmtPct(t.ml)} hint={`Meta de alerta: ${ML_ALERT}%`} tone={t.ml <= ML_ALERT ? 'bad' : t.ml >= 10 ? 'good' : undefined} />
        <Kpi icon={Weight} label="Peso (t)" value={fmt(t.weight / 1000, 1)} hint={`Frete/Ton Emp ${fmt(t.perTonCompany, 1)}`} />
        <Kpi icon={Users} label="Representantes" value={String(byRep.length)} hint={`${fmt(t.count / Math.max(byRep.length, 1), 1)} manifestos cada`} />
        <Kpi icon={AlertTriangle} label="ML baixo" value={String(lowCount)} hint={`Manifestos com ML ≤ ${ML_ALERT}%`} tone={lowCount ? 'bad' : 'good'} />
        <Kpi icon={AlertTriangle} label="Inconsistências" value={String(issues)} hint="ICMS fora da tabela" tone={issues ? 'bad' : 'good'} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Lucro por dia" subtitle="Evolução no período" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={daily} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={PRIMARY} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={PRIMARY} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis tickFormatter={short} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} width={48} />
                <Tooltip {...tooltipStyle} formatter={(v: number, n: string) => [n === 'Manifestos' ? v : money(v), n]} />
                <Area type="monotone" dataKey="profit" name="Lucro" stroke={PRIMARY} strokeWidth={2} fill="url(#gProfit)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Manifestos por TP" subtitle="Tipo de proprietário">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byTp} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="80%" paddingAngle={2} stroke="none">
                  {byTp.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                </Pie>
                <Tooltip {...tooltipStyle} formatter={(v: number, n: string) => [`${v} manifesto(s)`, n]} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {byTp.map((d, i) => (
              <span key={d.name} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: PALETTE[i % PALETTE.length] }} /> {d.name} ({d.value})
              </span>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Maiores lucros por representante" subtitle="Top 8">
          <div style={{ height: Math.max(220, topProfit.length * 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topProfit} layout="vertical" margin={{ left: 0, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" tickFormatter={short} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false}
                  tickFormatter={(v: string) => (v.length > 17 ? `${v.slice(0, 16)}…` : v)} />
                <Tooltip {...tooltipStyle} cursor={{ fill: 'hsl(var(--muted) / 0.4)' }} formatter={(v: number) => [money(v), 'Lucro']} />
                <Bar dataKey="profit" radius={[0, 4, 4, 0]}>
                  {topProfit.map((r) => <Cell key={r.key} fill={r.profit < 0 ? BAD : PRIMARY} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title="Menores ML por representante" subtitle={`Em vermelho: ML até ${ML_ALERT}%`}>
          <div style={{ height: Math.max(220, lowMl.length * 34) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={lowMl} layout="vertical" margin={{ left: 0, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} tickLine={false} axisLine={false}
                  tickFormatter={(v: string) => (v.length > 17 ? `${v.slice(0, 16)}…` : v)} />
                <Tooltip {...tooltipStyle} cursor={{ fill: 'hsl(var(--muted) / 0.4)' }} formatter={(v: number) => [fmtPct(v), 'ML']} />
                <Bar dataKey="ml" radius={[0, 4, 4, 0]}>
                  {lowMl.map((r) => <Cell key={r.key} fill={r.ml <= ML_ALERT ? BAD : GOOD} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel title="Pontos de atenção" subtitle={lowCount ? `${lowCount} manifesto(s) com ML até ${ML_ALERT}% — os ${attention.length} piores` : 'Nenhum manifesto com ML baixo no período'}>
        {attention.length > 0 && (
          <ul className="divide-y">
            {attention.map((m) => (
              <li key={m.key} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">Manifesto {m.number}</span>
                  <span className="block truncate text-xs text-muted-foreground">{repName(m.repKey)} · {fmtDate(m.date)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-medium text-red-500 dark:text-red-400">ML {fmtPct(m.ml)}</span>
                  <span className="block text-xs text-muted-foreground">Lucro {money(m.profit)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
