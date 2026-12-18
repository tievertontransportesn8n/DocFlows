'use client'

import { useRef } from 'react'
import { Flame, Paperclip, X } from 'lucide-react'
import { toast } from 'sonner'
import { SafeDate } from '@/components/safe-format'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { FILE_TYPES, fileType, MAX_FILE_MB, MAX_FILES, priorityInfo, statusInfo, type Tone } from '@/lib/tickets'

const TONES: Record<Tone, string> = {
  amber: 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300',
  blue: 'bg-sky-100 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300',
  green: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300',
  purple: 'bg-violet-100 text-violet-900 dark:bg-violet-500/15 dark:text-violet-300',
  gray: 'bg-muted text-muted-foreground',
  red: 'bg-red-100 text-red-900 dark:bg-red-500/15 dark:text-red-300',
}

export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', TONES[tone])}>{children}</span>
}

export const StatusPill = ({ value }: { value: string }) => <Pill tone={statusInfo(value).tone}>{statusInfo(value).label}</Pill>

const FLAMES: Record<string, string> = {
  CRITICA: 'fill-current text-red-600 dark:text-red-500',
  ALTA: 'text-red-600 dark:text-red-500',
  MEDIA: 'text-yellow-500 dark:text-yellow-400',
  BAIXA: 'text-green-600 dark:text-green-500',
}
/** Chama na cor da prioridade; a crítica é preenchida, para não se confundir com a alta. */
export function PriorityIcon({ value }: { value: string }) {
  const label = `Prioridade ${priorityInfo(value).label.toLowerCase()}`
  return <span role="img" aria-label={label} title={label} className="inline-flex"><Flame aria-hidden className={cn('h-5 w-5', FLAMES[value] ?? 'text-muted-foreground')} /></span>
}

/** Data e hora no horário de Brasília. */
export const TicketDate = ({ date, className }: { date: string; className?: string }) => (
  <SafeDate date={date} locale="pt-BR" className={className} options={{ dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }} />
)

export const formatSize = (bytes: number) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`

/** fetch em JSON que sempre devolve uma mensagem de erro legível. */
export async function api<T = any>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Sem conexão com o servidor. Tente novamente.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || data === null) throw new Error(data?.error || 'O servidor não respondeu corretamente. Tente novamente.')
  return data
}

/** Envia os arquivos um a um e devolve os nomes dos que falharam. */
export async function uploadFiles(ticketId: number, files: File[], messageId?: number): Promise<string[]> {
  const failed: string[] = []
  for (const file of files) {
    const form = new FormData()
    form.set('file', file)
    if (messageId) form.set('messageId', String(messageId))
    try {
      await api(`/api/tickets/${ticketId}/attachments`, 'POST', form)
    } catch {
      failed.push(file.name)
    }
  }
  return failed
}

/** Seleção de arquivos com as mesmas regras do servidor. */
export function FilePicker({ files, onChange, disabled, iconOnly }: { files: File[]; onChange: (files: File[]) => void; disabled?: boolean; iconOnly?: boolean }) {
  const input = useRef<HTMLInputElement>(null)

  function add(list: FileList | null) {
    const next = [...files]
    for (const file of Array.from(list ?? [])) {
      if (!fileType(file.name)) toast.error(`O tipo de "${file.name}" não é aceito.`)
      else if (file.size > MAX_FILE_MB * 1048576) toast.error(`"${file.name}" passa de ${MAX_FILE_MB} MB.`)
      else if (next.length >= MAX_FILES) { toast.error(`São até ${MAX_FILES} arquivos por envio.`); break }
      else next.push(file)
    }
    onChange(next)
    if (input.current) input.current.value = ''
  }

  return (
    // iconOnly: o botão entra na linha do campo de mensagem e os arquivos ficam em uma linha acima.
    <div className={iconOnly ? 'contents' : 'flex flex-wrap items-center gap-2'}>
      <input ref={input} type="file" multiple hidden aria-label="Anexar arquivos" accept={Object.keys(FILE_TYPES).map((e) => `.${e}`).join(',')} onChange={(e) => add(e.target.files)} />
      {iconOnly ? (
        <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label="Anexar arquivo" title="Anexar arquivo" disabled={disabled} onClick={() => input.current?.click()}><Paperclip className="h-5 w-5" /></Button>
      ) : (
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => input.current?.click()}>
          <Paperclip className="mr-1.5 h-3.5 w-3.5" /> Anexar arquivo
        </Button>
      )}
      {files.map((file, i) => (
        <span key={`${file.name}-${i}`} className={cn('inline-flex max-w-[220px] items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-xs', iconOnly && 'order-first')}>
          <span className="truncate">{file.name}</span>
          <button type="button" disabled={disabled} aria-label={`Remover ${file.name}`} className="rounded-full p-1 hover:bg-background" onClick={() => onChange(files.filter((_, n) => n !== i))}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      {iconOnly && files.length > 0 && <span className="order-first basis-full" />}
    </div>
  )
}
