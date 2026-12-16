/** Central de Avisos: tipos e formatos compartilhados entre servidor e navegador. */

export const NOTICE_TYPES = [
  { value: 'INFO', label: 'Informativo', hint: 'Comunicados gerais', bar: 'bg-sky-500', text: 'text-sky-500', soft: 'bg-sky-500/10 border-sky-500/30' },
  { value: 'ATENCAO', label: 'Atenção', hint: 'Requer cuidado ou ação', bar: 'bg-amber-500', text: 'text-amber-500', soft: 'bg-amber-500/10 border-amber-500/30' },
  { value: 'URGENTE', label: 'Urgente', hint: 'Prioridade máxima', bar: 'bg-red-500', text: 'text-red-500', soft: 'bg-red-500/10 border-red-500/30' },
  { value: 'MANUTENCAO', label: 'Manutenção / Sistema fora', hint: 'Indisponibilidade programada', bar: 'bg-violet-500', text: 'text-violet-500', soft: 'bg-violet-500/10 border-violet-500/30' },
] as const

export type NoticeType = (typeof NOTICE_TYPES)[number]['value']

export const noticeType = (value: string) => NOTICE_TYPES.find((t) => t.value === value) ?? NOTICE_TYPES[0]
export const isNoticeType = (v: unknown): v is NoticeType => NOTICE_TYPES.some((t) => t.value === v)

export const TITLE_MAX = 120
export const MESSAGE_MAX = 1000

/** Usuário é considerado "logado agora" se enviou sinal de presença nesta janela (o sinal sai a cada 1 min). */
export const ONLINE_WINDOW_MS = 3 * 60_000

/** Aviso como o navegador do destinatário o recebe. */
export type MyNotice = {
  id: number
  title: string
  message: string
  type: NoticeType
  authorName: string
  createdAt: string
  endsAt: string | null
  readAt: string | null
}

export type MyNoticesResponse = {
  canSend: boolean
  pending: MyNotice[]
  recent: MyNotice[]
}

export type NoticeTarget = {
  id: number
  name: string
  sectorName: string | null
  online: boolean
}

export type SentNotice = {
  id: number
  title: string
  message: string
  type: NoticeType
  authorName: string
  createdAt: string
  endsAt: string | null
  closedAt: string | null
  status: 'ATIVO' | 'ENCERRADO' | 'EXPIRADO'
  total: number
  read: number
  recipients: { id: number; name: string; readAt: string | null }[]
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}
