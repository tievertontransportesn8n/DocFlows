'use client'

import { useEffect, useState } from 'react'
import { Bell, CalendarDays, Clock } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { Reminder, fromLocalInput, toLocalInput, tomorrowAt9 } from '@/lib/reminders'

const CHIPS: { label: string; get: () => number }[] = [
  { label: '+15min', get: () => Date.now() + 15 * 60_000 },
  { label: '+30min', get: () => Date.now() + 30 * 60_000 },
  { label: '+1h', get: () => Date.now() + 60 * 60_000 },
  { label: '+3h', get: () => Date.now() + 3 * 60 * 60_000 },
  { label: 'Amanhã 9h', get: tomorrowAt9 },
]

export function ReminderDialog({
  open, onOpenChange, editing, about, onSave,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  editing?: Reminder | null
  /** Contexto exibido em "Sobre:" */
  about?: string
  onSave: (data: { message: string; dueAt: number; about?: string }) => void
}) {
  const [message, setMessage] = useState('')
  const [when, setWhen] = useState('')
  const [chip, setChip] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setMessage(editing?.message ?? '')
    setWhen(editing ? toLocalInput(editing.dueAt) : '')
    setChip(null)
    setError('')
  }, [open, editing])

  function pick(c: (typeof CHIPS)[number]) {
    setChip(c.label)
    setWhen(toLocalInput(c.get()))
    setError('')
  }

  function submit() {
    const dueAt = fromLocalInput(when)
    if (!message.trim()) return setError('Escreva a mensagem do lembrete.')
    if (dueAt === null) return setError('Escolha quando deseja ser avisado.')
    if (!editing && dueAt <= Date.now()) return setError('Escolha um horário no futuro.')
    onSave({ message: message.trim(), dueAt, about: editing?.about ?? about })
    onOpenChange(false)
  }

  const ctx = editing?.about ?? about

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-md gap-4 rounded-lg border border-neutral-800 bg-neutral-900 p-6 text-neutral-100 shadow-xl"
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit() }}
      >
        <div className="flex items-center gap-2 pr-6">
          <Bell className="h-5 w-5 text-primary" />
          <DialogTitle className="text-lg">{editing ? 'Editar lembrete' : 'Novo lembrete'}</DialogTitle>
        </div>
        <DialogDescription className="sr-only">Cadastre uma mensagem e o horário do aviso.</DialogDescription>

        <div className="flex items-center justify-between gap-2 text-sm text-neutral-400">
          <span className="min-w-0 truncate">{ctx ? <>Sobre: 👥 <b className="font-medium text-neutral-200">{ctx}</b></> : 'Lembrete pessoal'}</span>
          <kbd className="shrink-0 rounded border border-neutral-600 bg-neutral-800 px-1.5 py-0.5 font-mono text-[11px] text-neutral-300">Ctrl+Shift+9</kbd>
        </div>

        <textarea
          autoFocus
          value={message}
          onChange={(e) => { setMessage(e.target.value); setError('') }}
          rows={4}
          maxLength={500}
          placeholder="Para Suporte TI (Sistemas RodoEverton):"
          className="w-full resize-none rounded-md border border-neutral-700 bg-neutral-800 p-3 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />

        <div>
          <p className="mb-2 text-sm font-medium">Quando me avisar?</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {CHIPS.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => pick(c)}
                className={cn(
                  'rounded-md border px-3 py-1 text-sm transition-colors',
                  chip === c.label
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <input
              type="datetime-local"
              value={when}
              onChange={(e) => { setWhen(e.target.value); setChip(null); setError('') }}
              aria-label="Data e hora do lembrete"
              className="w-full rounded-md border border-neutral-700 bg-neutral-800 py-2 pl-3 pr-9 text-sm text-neutral-100 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary [color-scheme:dark]"
            />
            <CalendarDays className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          </div>
        </div>

        <p className="flex items-start gap-2 text-xs text-neutral-400">
          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          O envio sai até alguns segundos depois do horário escolhido (pequena variação, proteção anti-bloqueio).
        </p>

        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md border border-neutral-700 bg-transparent px-4 py-2 text-sm font-medium text-neutral-200 hover:bg-neutral-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={submit}
            className="rounded-md bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Salvar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
