'use client'

import { useEffect, useState } from 'react'
import { Bell, Check, Pencil, Plus, Trash2, AlarmClock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ReminderDialog } from '@/components/reminders/reminder-dialog'
import { useReminders } from '@/components/reminders/reminders-provider'
import { SoundSettings } from '@/components/reminders/sound-settings'
import { Reminder, fireTime, formatWhen, isOverdue } from '@/lib/reminders'

type Filter = 'ACTIVE' | 'OVERDUE' | 'DONE'

export function RemindersView() {
  const r = useReminders()
  const [filter, setFilter] = useState<Filter>('ACTIVE')
  const [editing, setEditing] = useState<Reminder | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])

  const overdue = r.reminders.filter((x) => isOverdue(x, now))
  const active = r.reminders.filter((x) => x.status === 'ACTIVE' && !isOverdue(x, now))
  const done = r.reminders.filter((x) => x.status === 'DONE')
  const list = (filter === 'ACTIVE' ? active : filter === 'OVERDUE' ? overdue : done)
    .slice()
    .sort((a, b) => (filter === 'DONE' ? (b.doneAt ?? 0) - (a.doneAt ?? 0) : fireTime(a) - fireTime(b)))

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Bell className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h1 className="font-display text-2xl font-semibold">Lembretes</h1>
          <p className="text-sm text-muted-foreground">Avisos com som e pop-up enquanto o DocFlows estiver aberto.</p>
        </div>
        <SoundSettings />
        <Button onClick={r.openNew} className="gap-2"><Plus className="h-4 w-4" /> Novo lembrete</Button>
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="mb-4">
        <TabsList>
          <TabsTrigger value="ACTIVE">Ativos ({active.length})</TabsTrigger>
          <TabsTrigger value="OVERDUE">Atrasados ({overdue.length})</TabsTrigger>
          <TabsTrigger value="DONE">Concluídos ({done.length})</TabsTrigger>
        </TabsList>
      </Tabs>

      {list.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">
          Nenhum lembrete nesta lista. Use <kbd className="rounded border px-1 font-mono text-xs">Ctrl+Shift+9</kbd> para criar um rapidamente.
        </div>
      ) : (
        <ul className="space-y-2">
          {list.map((x) => (
            <li key={x.id} className="flex items-start gap-3 rounded-xl border bg-card p-3">
              <div className="min-w-0 flex-1">
                <p className={`whitespace-pre-wrap break-words text-sm ${x.status === 'DONE' ? 'text-muted-foreground line-through' : ''}`}>{x.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {x.status === 'DONE' ? `Concluído em ${formatWhen(x.doneAt ?? x.dueAt)}` : formatWhen(x.dueAt)}
                  {isOverdue(x, now) && <span className="ml-2 font-medium text-destructive">atrasado</span>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {x.status === 'ACTIVE' && (
                  <>
                    <Button size="icon" variant="ghost" title="Marcar como concluído" onClick={() => r.complete(x.id)}><Check className="h-4 w-4" /></Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button size="icon" variant="ghost" title="Adiar"><AlarmClock className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {[5, 15, 30, 60].map((m) => (
                          <DropdownMenuItem key={m} onClick={() => r.snooze(x.id, m)}>Adiar {m < 60 ? `${m} min` : '1 h'}</DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button size="icon" variant="ghost" title="Editar" onClick={() => setEditing(x)}><Pencil className="h-4 w-4" /></Button>
                  </>
                )}
                <Button size="icon" variant="ghost" title="Excluir" onClick={() => r.remove(x.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ReminderDialog
        open={!!editing}
        onOpenChange={(v) => { if (!v) setEditing(null) }}
        editing={editing}
        onSave={(d) => editing && r.update(editing.id, { message: d.message, dueAt: d.dueAt })}
      />
    </div>
  )
}
