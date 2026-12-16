'use client'

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, Download, FileText, Headset, Loader2, Lock, SendHorizontal, User } from 'lucide-react'
import { toast } from 'sonner'
import { NoteBody } from '@/components/tickets/note'
import { api, FilePicker, formatSize, uploadFiles } from '@/components/tickets/ticket-ui'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { LIMITS } from '@/lib/tickets'

export type ChatFile = { id: number; name: string; size: number; mimeType: string }
export type ChatMessage = {
  id: number; kind: 'REPLY' | 'NOTE'; authorName: string; fromStaff: boolean; body: string
  /** Escrita por quem está lendo. */
  own: boolean
  /** Balão à direita: quem está lendo ou, para quem atende, toda a equipe. */
  mine: boolean
  legacyFiles: string[]; createdAt: string; emailStatus?: string | null; attachments: ChatFile[]
}

const ZONE = 'America/Sao_Paulo'
const dayOf = (date: Date) => date.toLocaleDateString('pt-BR', { timeZone: ZONE, day: '2-digit', month: '2-digit', year: 'numeric' })
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: ZONE, hour: '2-digit', minute: '2-digit' })
function dayLabel(iso: string) {
  const day = dayOf(new Date(iso))
  if (day === dayOf(new Date())) return 'Hoje'
  if (day === dayOf(new Date(Date.now() - 86_400_000))) return 'Ontem'
  return day
}

/** Conversa rolável, presa no fim enquanto a pessoa não sobe para ler mensagens antigas. */
export function ChatMessages({ messages }: { messages: ChatMessage[] }) {
  const box = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const [showJump, setShowJump] = useState(false)
  const last = messages[messages.length - 1]

  const toEnd = () => { if (box.current) box.current.scrollTop = box.current.scrollHeight }

  useLayoutEffect(() => {
    if (atEnd.current || last.own) toEnd()
  }, [last.id, last.own])

  // Imagens carregando e o campo de texto crescendo mudam a altura: continua no fim.
  useEffect(() => {
    const node = box.current
    if (!node) return
    const observer = new ResizeObserver(() => { if (atEnd.current) toEnd() })
    observer.observe(node)
    if (node.firstElementChild) observer.observe(node.firstElementChild)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box} role="log" aria-label="Mensagens" tabIndex={0}
        className="h-full overflow-y-auto bg-primary/5 focus-visible:outline-none"
        onScroll={(e) => {
          const el = e.currentTarget
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
          setShowJump(!atEnd.current)
        }}
      >
        <div className="px-3 py-4 sm:px-6">
          {messages.map((m, i) => {
            const previous = messages[i - 1]
            const newDay = !previous || dayOf(new Date(previous.createdAt)) !== dayOf(new Date(m.createdAt))
            const first = newDay || previous.mine !== m.mine || previous.authorName !== m.authorName || previous.kind !== m.kind
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <p className="my-3 flex justify-center"><span className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">{dayLabel(m.createdAt)}</span></p>
                )}
                <Bubble message={m} first={first} />
              </Fragment>
            )
          })}
        </div>
      </div>
      {showJump && (
        <Button size="icon" variant="outline" className="absolute bottom-4 right-5 rounded-full bg-card shadow-md" aria-label="Ir para a última mensagem" onClick={toEnd}><ArrowDown className="h-5 w-5" /></Button>
      )}
    </div>
  )
}

function Bubble({ message: m, first }: { message: ChatMessage; first: boolean }) {
  const note = m.kind === 'NOTE'
  return (
    <div className={cn('flex items-start gap-2.5', m.mine && 'flex-row-reverse', first ? 'mt-4' : 'mt-1')}>
      {/* Ícone e nome só na primeira mensagem de cada sequência; nas outras fica o espaço. */}
      <div className="flex w-14 shrink-0 flex-col items-center gap-1 text-center sm:w-20">
        {first && <>
          <span aria-hidden className={cn('flex h-9 w-9 items-center justify-center rounded-full', m.mine ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-300' : 'border bg-card text-foreground')}>
            {m.fromStaff ? <Headset className="h-5 w-5" /> : <User className="h-5 w-5" />}
          </span>
          <span className="line-clamp-2 w-full break-words text-[11px] font-medium leading-tight" title={m.authorName}>{m.authorName}</span>
        </>}
      </div>
      <article
        className={cn(
          'min-w-[88px] max-w-[75%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%]',
          note ? 'border border-dashed border-amber-400 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-950'
            : m.mine ? 'bg-neutral-200 text-neutral-900 dark:bg-neutral-300' : 'border bg-card',
          // Canto reto do lado de quem fala, só na primeira mensagem de cada sequência.
          first && (m.mine ? 'rounded-tr-sm' : 'rounded-tl-sm'),
        )}
      >
        {note && <p className="mb-1 flex items-center gap-1 text-xs font-semibold"><Lock className="h-3 w-3" /> Nota interna</p>}
        {m.attachments.length > 0 && (
          <div className="mb-1 flex flex-col gap-1.5">
            {m.attachments.map((f) => f.mimeType.startsWith('image/') ? (
              <a key={f.id} href={`/api/tickets/attachments/${f.id}`} target="_blank" rel="noopener noreferrer" title={f.name}>
                {/* eslint-disable-next-line @next/next/no-img-element -- arquivo privado, servido com a sessão do usuário */}
                <img src={`/api/tickets/attachments/${f.id}`} alt={f.name} className="max-h-72 max-w-full rounded-md object-contain" />
              </a>
            ) : (
              <a key={f.id} href={`/api/tickets/attachments/${f.id}`} className={cn('flex max-w-full items-center gap-2 rounded-lg px-3 py-2 hover:underline', m.mine && !note ? 'bg-black/10' : 'bg-foreground/10')}>
                <FileText className="h-5 w-5 shrink-0" /><span className="min-w-0 flex-1 truncate">{f.name}</span><span className="shrink-0 text-xs opacity-75">{formatSize(f.size)}</span><Download className="h-4 w-4 shrink-0" />
              </a>
            ))}
          </div>
        )}
        {note ? <NoteBody body={m.body} /> : <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>}
        {m.legacyFiles.length > 0 && <p className="mt-1 break-words text-xs opacity-75">Anexos guardados no sistema antigo: {m.legacyFiles.join(', ')}</p>}
        <p className="mt-0.5 text-right text-[11px] leading-none opacity-75">
          {m.emailStatus === 'FAILED' && <span className={cn('font-medium', note ? 'text-destructive' : 'text-red-800')}>e-mail não enviado · </span>}
          <time dateTime={m.createdAt}>{timeOf(m.createdAt)}</time>
        </p>
      </article>
    </div>
  )
}

/** Campo de mensagem: cresce com o texto, Enter envia e Shift+Enter quebra a linha. */
export function ChatComposer({ ticketId, onSent }: { ticketId: number; onSent: () => Promise<void> }) {
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)
  const field = useRef<HTMLTextAreaElement>(null)
  const ready = !sending && (!!body.trim() || files.length > 0)

  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight + 2, 160)}px`
  }, [body])

  async function send() {
    if (!ready) return
    setSending(true)
    try {
      const text = body.trim() || (files.length > 1 ? 'Arquivos anexados' : 'Arquivo anexado')
      const { id } = await api<{ id: number }>(`/api/tickets/${ticketId}/messages`, 'POST', { body: text })
      const failed = files.length ? await uploadFiles(ticketId, files, id) : []
      setBody('')
      setFiles([])
      if (failed.length) toast.warning(`Mensagem enviada, mas estes arquivos não foram: ${failed.join(', ')}`, { duration: 10000 })
    } catch (e: any) {
      toast.error(e.message)
    }
    // Também depois de um erro: o chamado pode ter sido resolvido nesse meio-tempo.
    await onSent()
    setSending(false)
    field.current?.focus()
  }

  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
      <FilePicker iconOnly files={files} onChange={setFiles} disabled={sending} />
      <Textarea
        ref={field} rows={1} value={body} maxLength={LIMITS.message} readOnly={sending} aria-label="Mensagem" placeholder="Digite uma mensagem"
        className="min-h-[44px] w-0 flex-1 resize-none rounded-3xl px-4 py-2.5 leading-relaxed"
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          // No celular, Enter quebra a linha, como no WhatsApp.
          if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia('(pointer: coarse)').matches) return
          e.preventDefault()
          send()
        }}
      />
      <Button type="submit" size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label="Enviar mensagem" disabled={!ready}>
        {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <SendHorizontal className="h-5 w-5" />}
      </Button>
    </form>
  )
}
