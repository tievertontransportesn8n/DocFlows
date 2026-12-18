'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import {
  AlertCircle, CalendarDays, CheckSquare, ChevronLeft, ChevronRight, Circle, CircleCheck, CircleDot,
  Flame, History, Inbox, KanbanSquare, ListTodo, Minus, ArrowDown, TriangleAlert, MoreHorizontal, Pencil, Plus, Search, Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CardDialog } from '@/components/kanban/card-dialog'
import { TimelineDialog } from '@/components/kanban/timeline-dialog'
import {
  Board, Bucket, Card, KanbanState, PRIORITY_LABEL, PROGRESS_LABEL, formatDue, isCardOverdue, loadKanban, moveCard,
  newBoard, newCard, recordHistory, saveKanban, uid,
} from '@/lib/kanban'
// Nomes de quadros, listas e tarefas são pessoais e não vão para o log.
import { track } from '@/lib/track'

const SOFT = {
  green: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  red: 'bg-red-500/10 text-red-500 dark:text-red-400',
  amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  gray: 'bg-muted text-muted-foreground',
}

/** Ícone da lista conforme o nome dela. */
function listIcon(name: string) {
  if (/conclu|feito|finaliz|done/i.test(name)) return { Icon: CircleCheck, tone: SOFT.green }
  if (/urgent|priorit|priorid/i.test(name)) return { Icon: Flame, tone: SOFT.red }
  if (/andamento|fazendo|execu|doing/i.test(name)) return { Icon: CircleDot, tone: SOFT.sky }
  if (/backlog/i.test(name)) return { Icon: Inbox, tone: SOFT.violet }
  if (/fazer|pendente|to ?do/i.test(name)) return { Icon: ListTodo, tone: SOFT.amber }
  return { Icon: ListTodo, tone: SOFT.gray }
}

const PRIORITY_ICON = {
  LOW: { Icon: ArrowDown, tone: SOFT.gray },
  MEDIUM: { Icon: Minus, tone: SOFT.sky },
  HIGH: { Icon: TriangleAlert, tone: SOFT.red },
  URGENT: { Icon: Flame, tone: SOFT.red },
}

type Drop = { bucketId: string; index: number } | null

export function KanbanView() {
  const { data: session } = useSession()
  const u = session?.user as any
  const user: string | null = u?.id ?? null

  const [state, setState] = useState<KanbanState>({ boards: [], activeBoardId: null })
  const [loaded, setLoaded] = useState(false)
  const [query, setQuery] = useState('')
  const [nameDialog, setNameDialog] = useState<null | { mode: 'new-board' | 'rename-board'; value: string }>(null)
  const [openCard, setOpenCard] = useState<{ cardId: string; bucketId: string } | null>(null)
  const [timelineId, setTimelineId] = useState<string | null>(null)
  const [renamingBucket, setRenamingBucket] = useState<string | null>(null)
  const [drop, setDrop] = useState<Drop>(null)
  const dragId = useRef<string | null>(null)

  useEffect(() => {
    if (!user) return
    setState(loadKanban(user))
    setLoaded(true)
  }, [user])

  useEffect(() => {
    if (!user) return
    const onStorage = (e: StorageEvent) => { if (e.key === `docflows:kanban:${user}`) setState(loadKanban(user)) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [user])

  const commit = useCallback((fn: (s: KanbanState) => KanbanState) => {
    if (!user) return
    // Relê do storage para não sobrescrever alterações de outra aba
    const next = fn(loadKanban(user))
    saveKanban(user, next)
    setState(next)
  }, [user])

  const board: Board | null = state.boards.find((b) => b.id === state.activeBoardId) ?? state.boards[0] ?? null

  const findCard = (id: string) => board?.buckets.flatMap((b) => b.cards).find((c) => c.id === id)

  const updateBoard = useCallback((fn: (b: Board) => Board) => {
    commit((s) => {
      const id = s.activeBoardId && s.boards.some((b) => b.id === s.activeBoardId) ? s.activeBoardId : s.boards[0]?.id
      return { ...s, boards: s.boards.map((b) => (b.id === id ? recordHistory(b, fn(b)) : b)) }
    })
  }, [commit])

  const updateBucket = (bucketId: string, fn: (b: Bucket) => Bucket) =>
    updateBoard((b) => ({ ...b, buckets: b.buckets.map((x) => (x.id === bucketId ? fn(x) : x)) }))

  // ---------- quadros ----------
  function submitName() {
    if (!nameDialog) return
    const name = nameDialog.value.trim()
    if (!name) return
    if (nameDialog.mode === 'new-board') {
      const nb = newBoard(name)
      commit((s) => ({ boards: [...s.boards, nb], activeBoardId: nb.id }))
      track('KANBAN_CREATE_BOARD')
    } else {
      updateBoard((b) => ({ ...b, name }))
      if (board && board.name !== name) track('KANBAN_RENAME_BOARD')
    }
    setNameDialog(null)
  }

  function deleteBoard() {
    if (!board || !confirm(`Excluir o quadro "${board.name}" e todas as suas tarefas?`)) return
    commit((s) => {
      const boards = s.boards.filter((b) => b.id !== board.id)
      return { boards, activeBoardId: boards[0]?.id ?? null }
    })
    track('KANBAN_DELETE_BOARD')
  }

  // ---------- listas (buckets) ----------
  function addBucket() {
    const id = uid()
    updateBoard((b) => ({ ...b, buckets: [...b.buckets, { id, name: 'Nova lista', cards: [] }] }))
    setRenamingBucket(id)
    track('KANBAN_CREATE_LIST')
  }

  function renameBucket(id: string, name: string) {
    const n = name.trim()
    // Enter e blur podem chamar em sequência: compara com o valor já salvo
    const previous = user && loadKanban(user).boards.flatMap((b) => b.buckets).find((b) => b.id === id)?.name
    if (n && n !== previous) {
      updateBucket(id, (b) => ({ ...b, name: n }))
      track('KANBAN_RENAME_LIST')
    }
    setRenamingBucket(null)
  }

  function shiftBucket(id: string, dir: -1 | 1) {
    updateBoard((b) => {
      const i = b.buckets.findIndex((x) => x.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= b.buckets.length) return b
      const buckets = b.buckets.slice()
      ;[buckets[i], buckets[j]] = [buckets[j], buckets[i]]
      return { ...b, buckets }
    })
    track('KANBAN_MOVE_LIST')
  }

  function deleteBucket(bk: Bucket) {
    const msg = bk.cards.length
      ? `Excluir a lista "${bk.name}" e suas ${bk.cards.length} tarefa(s)?`
      : `Excluir a lista "${bk.name}"?`
    if (!confirm(msg)) return
    updateBoard((b) => ({ ...b, buckets: b.buckets.filter((x) => x.id !== bk.id) }))
    track('KANBAN_DELETE_LIST', undefined, `${bk.cards.length} tarefa(s)`)
  }

  // ---------- tarefas ----------
  function addCard(bucketId: string, title: string) {
    updateBoard((b) => ({
      ...b,
      buckets: b.buckets.map((x) => (x.id === bucketId ? { ...x, cards: [...x.cards, newCard(title, x.name)] } : x)),
    }))
    track('KANBAN_CREATE_CARD')
  }

  function saveCard(c: Card) {
    updateBoard((b) => ({
      ...b,
      buckets: b.buckets.map((x) => ({ ...x, cards: x.cards.map((y) => (y.id === c.id ? c : y)) })),
    }))
    const previous = findCard(c.id)
    if (!previous || JSON.stringify(previous) === JSON.stringify(c)) return
    const progress = previous.progress !== c.progress ? `${PROGRESS_LABEL[previous.progress]} → ${PROGRESS_LABEL[c.progress]}` : undefined
    track('KANBAN_UPDATE_CARD', undefined, progress)
  }

  function deleteCard(id: string) {
    updateBoard((b) => ({ ...b, buckets: b.buckets.map((x) => ({ ...x, cards: x.cards.filter((y) => y.id !== id) })) }))
    track('KANBAN_DELETE_CARD')
  }

  // ---------- arrastar e soltar ----------
  function dropIndex(e: React.DragEvent<HTMLElement>): number {
    const els = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-card-id]'))
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect()
      if (e.clientY < r.top + r.height / 2) return i
    }
    return els.length
  }

  function onDropColumn(bucketId: string, e: React.DragEvent) {
    e.preventDefault()
    const id = dragId.current
    const target = drop
    dragId.current = null
    setDrop(null)
    if (!id || !target || !board) return
    let index = target.index
    const from = board.buckets.find((b) => b.cards.some((c) => c.id === id))
    if (from && from.id === bucketId && from.cards.findIndex((c) => c.id === id) < index) index -= 1
    updateBoard((b) => moveCard(b, id, bucketId, index))
    const to = board.buckets.find((b) => b.id === bucketId)
    if (from && to && from.id !== to.id) track('KANBAN_MOVE_CARD')
  }

  const q = query.trim().toLowerCase()
  const filtering = q.length > 0
  const editing = openCard && board
    ? board.buckets.find((b) => b.id === openCard.bucketId)?.cards.find((c) => c.id === openCard.cardId) ?? null
    : null
  const editingBucket = board?.buckets.find((b) => b.cards.some((c) => c.id === openCard?.cardId))

  if (!loaded) return null

  return (
    <div className="flex min-h-full flex-col p-4 sm:p-6">
      {/* Cabeçalho */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <KanbanSquare className="h-5 w-5" />
        </div>
        <div className="mr-auto">
          <h1 className="font-display text-2xl font-semibold leading-tight">Kanban</h1>
          <p className="text-sm text-muted-foreground">Organize suas tarefas em listas e quadros.</p>
        </div>

        {board && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar tarefas" className="w-44 pl-8" />
            </div>
            <Select value={board.id} onValueChange={(id) => commit((s) => ({ ...s, activeBoardId: id }))}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {state.boards.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" title="Renomear quadro" aria-label="Renomear quadro"
              onClick={() => setNameDialog({ mode: 'rename-board', value: board.name })}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" title="Excluir quadro" aria-label="Excluir quadro" onClick={deleteBoard}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </>
        )}
        <Button onClick={() => setNameDialog({ mode: 'new-board', value: '' })} className="gap-2">
          <Plus className="h-4 w-4" /> Novo quadro
        </Button>
      </div>

      {!board ? (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed p-10 text-center">
          <div>
            <KanbanSquare className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <p className="mb-1 font-medium">Nenhum quadro ainda</p>
            <p className="mb-4 text-sm text-muted-foreground">Crie um quadro para começar a organizar suas tarefas em listas.</p>
            <Button onClick={() => setNameDialog({ mode: 'new-board', value: '' })}><Plus className="mr-2 h-4 w-4" /> Criar quadro</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-stretch gap-3 overflow-x-auto pb-3">
          {board.buckets.map((bk, bi) => {
            const cards = filtering ? bk.cards.filter((c) => c.title.toLowerCase().includes(q)) : bk.cards
            const isTarget = drop?.bucketId === bk.id
            const { Icon: ListIcon, tone } = listIcon(bk.name)
            return (
              <section
                key={bk.id}
                aria-label={`Lista ${bk.name}`}
                className={cn(
                  'flex w-72 shrink-0 flex-col rounded-lg border bg-muted/40 transition-colors',
                  isTarget && 'border-primary/60 bg-primary/5',
                )}
                onDragOver={(e) => {
                  if (!dragId.current || filtering) return
                  e.preventDefault()
                  const index = dropIndex(e)
                  if (drop?.bucketId !== bk.id || drop.index !== index) setDrop({ bucketId: bk.id, index })
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop((d) => (d?.bucketId === bk.id ? null : d))
                }}
                onDrop={(e) => onDropColumn(bk.id, e)}
              >
                {/* Título da lista */}
                <header className="flex items-center gap-1 px-3 pb-2 pt-3">
                  <span aria-hidden className={cn('mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md', tone)}>
                    <ListIcon className="h-3.5 w-3.5" />
                  </span>
                  {renamingBucket === bk.id ? (
                    <Input
                      autoFocus
                      defaultValue={bk.name}
                      maxLength={60}
                      className="h-8"
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={(e) => renameBucket(bk.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') renameBucket(bk.id, e.currentTarget.value)
                        if (e.key === 'Escape') setRenamingBucket(null)
                      }}
                    />
                  ) : (
                    <button
                      className="min-w-0 flex-1 truncate text-left text-sm font-semibold hover:underline"
                      title="Clique para renomear"
                      onClick={() => setRenamingBucket(bk.id)}
                    >
                      {bk.name} <span className="ml-1 font-normal text-muted-foreground">{bk.cards.length}</span>
                    </button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost" className="h-7 w-7" aria-label={`Opções da lista ${bk.name}`}>
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setRenamingBucket(bk.id)}><Pencil className="mr-2 h-4 w-4" /> Renomear</DropdownMenuItem>
                      <DropdownMenuItem disabled={bi === 0} onClick={() => shiftBucket(bk.id, -1)}><ChevronLeft className="mr-2 h-4 w-4" /> Mover para a esquerda</DropdownMenuItem>
                      <DropdownMenuItem disabled={bi === board.buckets.length - 1} onClick={() => shiftBucket(bk.id, 1)}><ChevronRight className="mr-2 h-4 w-4" /> Mover para a direita</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => deleteBucket(bk)}><Trash2 className="mr-2 h-4 w-4" /> Excluir lista</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </header>

                <QuickAdd onAdd={(t) => addCard(bk.id, t)} />

                {/* Cartões */}
                <div className="min-h-[2rem] flex-1 space-y-2 px-3 pb-3">
                  {cards.map((c, i) => (
                    <div key={c.id}>
                      {isTarget && drop!.index === i && <DropLine />}
                      <TaskCard
                        card={c}
                        draggable={!filtering}
                        onDragStart={(e) => { dragId.current = c.id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id) }}
                        onDragEnd={() => { dragId.current = null; setDrop(null) }}
                        onOpen={() => setOpenCard({ cardId: c.id, bucketId: bk.id })}
                        onTimeline={() => setTimelineId(c.id)}
                        onToggleDone={() => saveCard({ ...c, progress: c.progress === 'DONE' ? 'TODO' : 'DONE' })}
                      />
                    </div>
                  ))}
                  {isTarget && drop!.index >= cards.length && <DropLine />}
                  {cards.length === 0 && !isTarget && (
                    <p className="py-2 text-center text-xs text-muted-foreground">{filtering ? 'Sem resultados' : 'Arraste tarefas para cá'}</p>
                  )}
                </div>
              </section>
            )
          })}

          <button
            onClick={addBucket}
            className="flex h-fit w-72 shrink-0 items-center gap-2 rounded-lg border border-dashed px-3 py-3 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
          >
            <Plus className="h-4 w-4" /> Adicionar nova lista
          </button>
        </div>
      )}

      <TimelineDialog card={(timelineId && findCard(timelineId)) || null} onClose={() => setTimelineId(null)} />

      <CardDialog
        card={editing}
        bucketName={editingBucket?.name ?? ''}
        onClose={() => setOpenCard(null)}
        onSave={saveCard}
        onDelete={deleteCard}
      />

      <Dialog open={!!nameDialog} onOpenChange={(v) => { if (!v) setNameDialog(null) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{nameDialog?.mode === 'new-board' ? 'Novo quadro' : 'Renomear quadro'}</DialogTitle>
            <DialogDescription>Dê um nome ao quadro, por exemplo o projeto ou a área.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            maxLength={80}
            placeholder="Nome do quadro"
            value={nameDialog?.value ?? ''}
            onChange={(e) => setNameDialog((d) => (d ? { ...d, value: e.target.value } : d))}
            onKeyDown={(e) => { if (e.key === 'Enter') submitName() }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNameDialog(null)}>Cancelar</Button>
            <Button onClick={submitName} disabled={!nameDialog?.value.trim()}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function DropLine() {
  return <div className="my-1 h-0.5 rounded bg-primary" />
}

function QuickAdd({ onAdd }: { onAdd: (title: string) => void }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')

  function submit() {
    const t = value.trim()
    if (t) onAdd(t)
    setValue('')
  }

  if (!open) {
    return (
      <div className="px-3 pb-2">
        <button
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm text-primary hover:bg-primary/10"
        >
          <Plus className="h-4 w-4" /> Adicionar tarefa
        </button>
      </div>
    )
  }
  return (
    <div className="px-3 pb-2">
      <Input
        autoFocus
        value={value}
        maxLength={200}
        placeholder="Título da tarefa"
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => { submit(); setOpen(false) }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit()
          if (e.key === 'Escape') { setValue(''); setOpen(false) }
        }}
      />
      <p className="mt-1 text-[11px] text-muted-foreground">Enter adiciona · Esc cancela</p>
    </div>
  )
}

function TaskCard({
  card, draggable, onDragStart, onDragEnd, onOpen, onTimeline, onToggleDone,
}: {
  card: Card
  draggable: boolean
  onDragStart: (e: React.DragEvent) => void
  onDragEnd: () => void
  onOpen: () => void
  onTimeline: () => void
  onToggleDone: () => void
}) {
  const overdue = isCardOverdue(card)
  const done = card.checklist.filter((i) => i.done).length
  const completed = card.progress === 'DONE'
  const urgent = (card.priority === 'URGENT' || card.priority === 'HIGH') && !completed
  const priority = PRIORITY_ICON[card.priority]
  const ProgressIcon = card.progress === 'DONE' ? CircleCheck : card.progress === 'DOING' ? CircleDot : Circle
  return (
    <article
      data-card-id={card.id}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onOpen() }}
      tabIndex={0}
      className={cn(
        'group cursor-pointer rounded-md border bg-card p-3 shadow-sm transition-colors hover:border-primary/50',
        draggable && 'active:cursor-grabbing',
        completed && 'border-emerald-500/30',
        urgent && 'border-red-500/30',
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label={card.progress === 'DONE' ? 'Marcar como não concluída' : 'Marcar como concluída'}
          onClick={(e) => { e.stopPropagation(); onToggleDone() }}
          className={cn(
            'mt-0.5 shrink-0 rounded-full',
            completed ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : card.progress === 'DOING' ? 'text-sky-600 dark:text-sky-400'
                : 'text-muted-foreground hover:text-emerald-500',
          )}
        >
          <ProgressIcon className="h-4 w-4" />
        </button>
        <p className={cn('min-w-0 flex-1 break-words text-sm', card.progress === 'DONE' && 'text-muted-foreground line-through')}>{card.title}</p>
        {!completed && (
          <span title={`Prioridade: ${PRIORITY_LABEL[card.priority]}`} className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', priority.tone)}>
            <priority.Icon className="h-3.5 w-3.5" />
          </span>
        )}
        {completed && (
          <button
            type="button"
            title="Ver linha do tempo"
            aria-label={`Ver linha do tempo de ${card.title}`}
            onClick={(e) => { e.stopPropagation(); onTimeline() }}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 transition-colors hover:bg-emerald-500/20 dark:text-emerald-400"
          >
            <History className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {(card.due || card.checklist.length > 0 || card.priority === 'HIGH' || card.priority === 'URGENT') && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-6 text-xs text-muted-foreground">
          {(card.priority === 'HIGH' || card.priority === 'URGENT') && (
            <span className={cn('flex items-center gap-1', urgent && 'font-medium text-red-500 dark:text-red-400')}>
              <AlertCircle className="h-3.5 w-3.5" /> {PRIORITY_LABEL[card.priority]}
            </span>
          )}
          {card.due && (
            <span className={cn('flex items-center gap-1', overdue && 'font-medium text-destructive')}>
              <CalendarDays className="h-3.5 w-3.5" /> {formatDue(card.due)}
            </span>
          )}
          {card.checklist.length > 0 && (
            <span className="flex items-center gap-1"><CheckSquare className="h-3.5 w-3.5" /> {done}/{card.checklist.length}</span>
          )}
        </div>
      )}
    </article>
  )
}
