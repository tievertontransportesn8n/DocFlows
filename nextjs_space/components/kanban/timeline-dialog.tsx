'use client'

import { ArrowRightLeft, CalendarDays, CheckSquare, CircleCheck, CircleDot, Flag, Plus, RotateCcw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, HistoryKind } from '@/lib/kanban'

const ICONS: Record<HistoryKind | 'CREATED', typeof Plus> = {
  CREATED: Plus, STARTED: CircleDot, DONE: CircleCheck, REOPENED: RotateCcw,
  MOVED: ArrowRightLeft, PRIORITY: Flag, DUE: CalendarDays, CHECK: CheckSquare,
}

const dateTime = (at: number) =>
  new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

function duration(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'menos de 1 min'
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  if (d) return h ? `${d} d ${h} h` : `${d} d`
  if (h) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`
  return `${min} min`
}

export function TimelineDialog({ card, onClose }: { card: Card | null; onClose: () => void }) {
  if (!card) return null
  const history = card.history ?? []
  const completedAt = [...history].reverse().find((e) => e.kind === 'DONE')?.at
  const steps = [{ at: card.createdAt, kind: 'CREATED' as const, text: 'Tarefa criada' }, ...history]

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[80vh] max-w-sm overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="break-words pr-6 text-base">{card.title}</DialogTitle>
          <DialogDescription>
            {completedAt
              ? `Concluída em ${duration(completedAt - card.createdAt)}`
              : 'Concluída antes do registro da linha do tempo'}
          </DialogDescription>
        </DialogHeader>
        <ol>
          {steps.map((s, i) => {
            const Icon = ICONS[s.kind]
            return (
              <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                {i < steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-3 top-6 w-px bg-border" />}
                <span className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground',
                  s.kind === 'DONE' && 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                )}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 pt-0.5">
                  <p className="break-words text-sm">{s.text}</p>
                  <p className="text-xs text-muted-foreground">{dateTime(s.at)}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </DialogContent>
    </Dialog>
  )
}
