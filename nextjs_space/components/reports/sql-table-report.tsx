'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { RefreshInfo, type RefreshMeta } from '@/components/reports/refresh-info'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ReportTable, type Column } from '@/components/reports/report-table'
import { formatCell, isNumericType, type ReportField } from '@/lib/reports/fields'

type Row = Record<string, unknown> & { __i: number }

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const last31 = () => ({ from: iso(new Date(Date.now() - 30 * 86_400_000)), to: iso(new Date()) })

/** Relatório genérico: mostra o resultado do SQL cadastrado, com as colunas mapeadas em F2. */
export function SqlTableReport({ reportId, title, sector }: { reportId: number; title: string; sector: string }) {
  const [period, setPeriod] = useState(last31)
  const [data, setData] = useState<{ rows: Row[]; fields: ReportField[]; usesPeriod: boolean; limited: boolean } | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [shown, setShown] = useState(0)
  const [applied, setApplied] = useState(period)
  const [meta, setMeta] = useState<RefreshMeta | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const samePeriod = period.from === applied.from && period.to === applied.to

  /** refresh = consulta o banco de novo (conta no limite do dia); sem ele, lê os dados guardados. */
  const load = useCallback(async (p: { from: string; to: string }, refresh = false) => {
    setLoading(true); setError('')
    const res = await fetch(`/api/reports/${reportId}/data?from=${p.from}&to=${p.to}${refresh ? '&refresh=1' : ''}`).catch(() => null)
    const body = await res?.json().catch(() => null)
    if (body?.meta) setMeta(body.meta)
    if (res?.ok) {
      setData({ ...body, rows: (body.rows as Record<string, unknown>[]).map((r, __i) => ({ ...r, __i })) })
      setApplied(p)
      setNotice(body.notice ?? null)
    } else setError(body?.error ?? 'Não foi possível carregar o relatório.')
    setLoading(false)
  }, [reportId])
  useEffect(() => { void load(last31()) }, [load])

  const columns: Column<Row>[] = useMemo(() => (data?.fields ?? []).filter((f) => f.visible).map((f) => ({
    id: f.column,
    label: f.label,
    right: isNumericType(f.type),
    value: (r) => {
      const v = r[f.column]
      if (v === null || v === undefined || v === '') return null
      return isNumericType(f.type) && Number.isFinite(Number(v)) ? Number(v) : String(v)
    },
    text: (r) => formatCell(r[f.column], f.type),
  })), [data])

  return (
    <div className="mx-auto w-full max-w-[2200px] space-y-4 p-3 sm:space-y-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
          <p className="text-sm text-muted-foreground">{sector}{data ? ` · ${shown} registro(s)` : ''}</p>
        </div>
        <div className="grid w-full grid-cols-2 items-end gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {(data?.usesPeriod ?? true) && (
            <>
              <div className="space-y-1"><Label htmlFor="st-from" className="text-xs">De</Label><Input id="st-from" type="date" value={period.from} max={period.to} className="h-9 w-full sm:w-40" onChange={(e) => setPeriod({ ...period, from: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="st-to" className="text-xs">Até</Label><Input id="st-to" type="date" value={period.to} min={period.from} className="h-9 w-full sm:w-40" onChange={(e) => setPeriod({ ...period, to: e.target.value })} /></div>
            </>
          )}
          <Button size="sm" className="col-span-2 h-9 sm:col-span-1" disabled={loading || (samePeriod && !!meta && meta.manualLeft <= 0)} onClick={() => void load(period, samePeriod)}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} {samePeriod ? 'Atualizar dados' : 'Consultar'}
          </Button>
        </div>
      </div>

      <RefreshInfo meta={meta} notice={notice} />

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500 dark:text-red-400">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> <span className="break-words">{error}</span>
        </div>
      )}

      {data && (
        <>
          {data.limited && <p className="text-xs text-muted-foreground">Mostrando apenas as primeiras linhas. Reduza o período para ver o restante.</p>}
          <ReportTable
            storageKey={`sql-${reportId}`}
            columns={columns}
            rows={data.rows}
            rowKey={(r) => String(r.__i)}
            onVisibleRows={(r) => setShown(r.length)}
          />
        </>
      )}

      {!data && loading && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed p-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Consultando o banco de dados...</div>
      )}
    </div>
  )
}
