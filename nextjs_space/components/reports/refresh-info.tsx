import { CheckCircle2, Clock, Database, History, TriangleAlert } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { RefreshMeta } from '@/lib/reports/refresh'

export type { RefreshMeta }

const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })

/** Painel padrão de todos os relatórios com banco: quando atualizou, quantas atualizações do dia já foram feitas e quantas faltam. */
export function RefreshInfo({ meta, notice }: { meta: RefreshMeta | null; notice?: string | null }) {
  if (!meta) return null
  const pendingAuto = meta.times.filter((t) => t.state === 'pending')
  const left = meta.limit - meta.used
  const exhausted = meta.used >= meta.limit
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border bg-card px-3 py-2.5 text-xs sm:px-4 sm:text-sm">
        <span className="inline-flex items-center gap-1.5">
          <Database className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Dados de</span>
          <b className="font-medium">{meta.fetchedAt ? dateTime(meta.fetchedAt) : '—'}</b>
        </span>

        <span className="inline-flex items-center gap-1.5" title="Consultas feitas ao banco hoje em relação ao limite do dia">
          <History className="h-4 w-4 text-muted-foreground" />
          <span className="text-muted-foreground">Atualizações hoje</span>
          <b className={cn('rounded-md px-1.5 py-0.5 font-semibold tabular-nums', exhausted ? 'bg-red-500/10 text-red-500 dark:text-red-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400')}>
            {meta.used}/{meta.limit}
          </b>
          <span className="text-muted-foreground">
            {exhausted ? 'limite atingido' : `faltam ${left}${pendingAuto.length ? ` (${pendingAuto.length} automática${pendingAuto.length > 1 ? 's' : ''} e ${meta.manualLeft} manua${meta.manualLeft === 1 ? 'l' : 'is'})` : ''}`}
          </span>
        </span>

        {meta.autoRefresh && meta.times.length > 0 && (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <span className="text-muted-foreground">Automáticas</span>
            {meta.times.map((t) => (
              <span
                key={t.time}
                title={t.state === 'done' ? 'Já executada' : t.state === 'pending' ? 'Aguardando o horário' : 'Não rodou (servidor fora do ar no horário)'}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 tabular-nums',
                  t.state === 'done' && 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                  t.state === 'pending' && 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
                  t.state === 'missed' && 'bg-muted text-muted-foreground line-through',
                )}
              >
                {t.state === 'done' && <CheckCircle2 className="h-3 w-3" />}
                {t.time}
              </span>
            ))}
          </span>
        )}
      </div>
      {notice && (
        <p role="status" className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {notice} Mostrando os últimos dados guardados.
        </p>
      )}
    </div>
  )
}
