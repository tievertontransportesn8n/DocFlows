export type Progress = 'TODO' | 'DOING' | 'DONE'
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'

export const PROGRESS_LABEL: Record<Progress, string> = {
  TODO: 'Não iniciada',
  DOING: 'Em andamento',
  DONE: 'Concluída',
}
export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: 'Baixa',
  MEDIUM: 'Média',
  HIGH: 'Importante',
  URGENT: 'Urgente',
}

export type ChecklistItem = { id: string; text: string; done: boolean }

export type HistoryKind = 'STARTED' | 'DONE' | 'REOPENED' | 'MOVED' | 'PRIORITY' | 'DUE' | 'CHECK'
export type HistoryEvent = { at: number; kind: HistoryKind; text: string }

export type Card = {
  id: string
  title: string
  notes: string
  progress: Progress
  priority: Priority
  /** yyyy-mm-dd (data local) ou null */
  due: string | null
  checklist: ChecklistItem[]
  createdAt: number
  /** Passos da tarefa, do mais antigo ao mais novo. Cartões antigos não têm. */
  history?: HistoryEvent[]
}

export type Bucket = { id: string; name: string; cards: Card[] }

export type Board = { id: string; name: string; buckets: Bucket[]; createdAt: number }

export type KanbanState = { boards: Board[]; activeBoardId: string | null }

const KEY = (uid: string) => `docflows:kanban:${uid}`

export const uid = () => crypto.randomUUID()

export function newBoard(name: string): Board {
  return {
    id: uid(),
    name,
    createdAt: Date.now(),
    buckets: ['A fazer', 'Em andamento', 'Concluído'].map((n) => ({ id: uid(), name: n, cards: [] })),
  }
}

export function newCard(title: string, bucketName?: string): Card {
  return {
    id: uid(),
    title,
    notes: '',
    // Cartão criado na coluna "Concluído" já nasce concluído
    progress: bucketName && /conclu/i.test(bucketName) ? 'DONE' : 'TODO',
    priority: 'MEDIUM',
    due: null,
    checklist: [],
    createdAt: Date.now(),
  }
}

const HISTORY_MAX = 100

/** Compara o quadro antes e depois de uma alteração e anota o que mudou em cada tarefa. */
export function recordHistory(before: Board, after: Board, at = Date.now()): Board {
  const old = new Map(before.buckets.flatMap((b) => b.cards.map((card) => [card.id, { card, bucket: b }] as const)))
  return {
    ...after,
    buckets: after.buckets.map((b) => ({
      ...b,
      cards: b.cards.map((c) => {
        const prev = old.get(c.id)
        const events: HistoryEvent[] = []
        const add = (kind: HistoryKind, text: string) => events.push({ at, kind, text })

        if (prev && prev.bucket.id !== b.id) add('MOVED', `Movida de "${prev.bucket.name}" para "${b.name}"`)
        if (prev) {
          if (prev.card.priority !== c.priority) add('PRIORITY', `Prioridade: ${PRIORITY_LABEL[prev.card.priority]} → ${PRIORITY_LABEL[c.priority]}`)
          if (prev.card.due !== c.due) add('DUE', c.due ? `Prazo definido para ${formatDue(c.due)}` : 'Prazo removido')
          for (const item of c.checklist) {
            if (item.done && !prev.card.checklist.find((i) => i.id === item.id)?.done) add('CHECK', `Item concluído: ${item.text}`)
          }
        }
        // Cartão novo entra como "Não iniciada"; só há passo se já nasceu em outro andamento
        const from = prev?.card.progress ?? 'TODO'
        if (from !== c.progress) {
          if (c.progress === 'DONE') add('DONE', 'Concluída')
          else if (from === 'DONE') add('REOPENED', 'Reaberta')
          else if (c.progress === 'DOING') add('STARTED', 'Iniciada')
          else add('REOPENED', 'Voltou para não iniciada')
        }

        if (!events.length) return c
        return { ...c, history: [...(prev?.card.history ?? []), ...events].slice(-HISTORY_MAX) }
      }),
    })),
  }
}

export function loadKanban(user: string): KanbanState {
  try {
    const raw = localStorage.getItem(KEY(user))
    const s = raw ? JSON.parse(raw) : null
    if (s && Array.isArray(s.boards)) return s
  } catch {}
  return { boards: [], activeBoardId: null }
}

export function saveKanban(user: string, s: KanbanState) {
  try { localStorage.setItem(KEY(user), JSON.stringify(s)) } catch {}
}

export function todayStr(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function isCardOverdue(c: Card): boolean {
  return !!c.due && c.progress !== 'DONE' && c.due < todayStr()
}

export function formatDue(due: string): string {
  const [y, m, d] = due.split('-')
  return `${d}/${m}/${y}`
}

/** Move um cartão para outra coluna/posição. Devolve novo board (imutável). */
export function moveCard(board: Board, cardId: string, toBucketId: string, toIndex: number): Board {
  let moving: Card | null = null
  const stripped = board.buckets.map((b) => {
    const hit = b.cards.find((c) => c.id === cardId)
    if (!hit) return b
    moving = hit
    return { ...b, cards: b.cards.filter((c) => c.id !== cardId) }
  })
  if (!moving) return board
  const card: Card = moving
  return {
    ...board,
    buckets: stripped.map((b) => {
      if (b.id !== toBucketId) return b
      const cards = b.cards.slice()
      const at = Math.max(0, Math.min(toIndex, cards.length))
      const nextCard: Card = /conclu/i.test(b.name) && card.progress !== 'DONE' ? { ...card, progress: 'DONE' } : card
      cards.splice(at, 0, nextCard)
      return { ...b, cards }
    }),
  }
}
