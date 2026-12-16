'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Download, FileText, Loader2, Lock, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { api, FilePicker, formatSize, StatusPill, TicketDate, uploadFiles } from '@/components/tickets/ticket-ui'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { NoteBody, NoteForm } from '@/components/tickets/note'
import { cn } from '@/lib/utils'
import { CLOSED_STATUS, LIMITS, TICKET_PRIORITIES, TICKET_STATUSES, WAITING_STAFF } from '@/lib/tickets'

type FileInfo = { id: number; name: string; size: number; mimeType: string }
type Message = {
  id: number; kind: 'REPLY' | 'NOTE' | 'EVENT'; authorName: string; fromStaff: boolean; body: string
  legacyFiles: string[]; createdAt: string; emailStatus?: string | null; attachments: FileInfo[]
}
type Ticket = {
  id: number; legacyCode: string | null; title: string; description: string; summary: string | null; status: string; priority: string
  category: Option | null; subject: Option | null; sectorName: string | null; requesterName: string; contactEmail: string | null
  anydesk: string | null; assigneeId: number | null; assigneeName: string | null; legacyFiles: string[]; createdAt: string
  closedAt: string | null; linked: boolean; isStaff: boolean; messages: Message[]; attachments: FileInfo[]
}
type Option = { id: number; name: string }
type Meta = { categories: (Option & { subjects: Option[] })[]; staff: { id: number; name: string }[] }

const NONE = '@none'

export function TicketDetail({ id }: { id: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      setTicket(await api<Ticket>(`/api/tickets/${id}`))
      setError('')
    } catch (e: any) {
      setError(e.message)
    }
  }, [id])

  useEffect(() => {
    load()
    const timer = setInterval(load, 30_000)
    return () => clearInterval(timer)
  }, [load])

  const isStaff = ticket?.isStaff
  useEffect(() => {
    if (isStaff) api<Meta>('/api/tickets/meta').then(setMeta).catch(() => {})
  }, [isStaff])

  async function update(patch: Record<string, unknown>, done = 'Chamado atualizado') {
    setSaving(true)
    try {
      await api(`/api/tickets/${id}`, 'PATCH', patch)
      await load()
      toast.success(done)
      return true
    } catch (e: any) {
      toast.error(e.message)
      return false
    } finally {
      setSaving(false)
    }
  }

  if (!ticket) {
    return (
      <div>
        <Topbar />
        <div className="mx-auto max-w-[1100px] space-y-4 p-6">
          {error
            ? <><p className="text-sm text-destructive">{error}</p><Button asChild variant="outline"><Link href="/chamados">Voltar aos chamados</Link></Button></>
            : <><Skeleton className="h-8 w-1/2" /><Skeleton className="h-40 w-full" /></>}
        </div>
      </div>
    )
  }

  const closed = ticket.status === CLOSED_STATUS
  // A categoria atual pode estar inativa: continua aparecendo neste chamado.
  const categories: Option[] = [...(meta?.categories ?? [])]
  if (ticket.category && !categories.some((c) => c.id === ticket.category!.id)) categories.unshift(ticket.category)
  const subjects = [...(meta?.categories.find((c) => c.id === ticket.category?.id)?.subjects ?? [])]
  if (ticket.subject && !subjects.some((s) => s.id === ticket.subject!.id)) subjects.unshift(ticket.subject)
  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1100px] p-6">
        <Link href="/chamados" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Chamados</Link>
        <div className="mb-6 mt-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="break-words font-display text-2xl font-bold tracking-tight">{ticket.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">#{ticket.id}{ticket.legacyCode && ` · ${ticket.legacyCode}`} · aberto em <TicketDate date={ticket.createdAt} /></p>
          </div>
          <StatusPill value={ticket.status} />
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-4">
            {ticket.summary && (
              <section aria-label="Resumo" className="rounded-xl bg-muted p-4">
                <h2 className="text-xs font-medium text-muted-foreground">Resumo</h2>
                <p className="mt-1 break-words text-sm leading-relaxed">{ticket.summary}</p>
              </section>
            )}
            <Bubble author={ticket.requesterName} date={ticket.createdAt} body={ticket.description} files={ticket.attachments} legacyFiles={ticket.legacyFiles} />
            {ticket.messages.map((m) => (m.kind === 'EVENT' ? (
              <p key={m.id} className="break-words px-4 text-center text-xs text-muted-foreground">
                {m.body} · {m.authorName} · <TicketDate date={m.createdAt} />{m.emailStatus && <EmailStatus status={m.emailStatus} />}
              </p>
            ) : (
              <Bubble key={m.id} author={m.authorName} date={m.createdAt} body={m.body} files={m.attachments} legacyFiles={m.legacyFiles} staff={m.fromStaff} note={m.kind === 'NOTE'} emailStatus={m.emailStatus} />
            )))}
            <Composer ticket={ticket} onSent={load} />
            {ticket.isStaff && <NoteForm ticketId={ticket.id} onSaved={load} />}
          </div>

          <aside className="space-y-5 self-start rounded-xl border bg-card p-5 lg:sticky lg:top-20">
            {ticket.isStaff ? (
              <>
                <Choice label="Situação" value={ticket.status} disabled={saving} options={TICKET_STATUSES.map((s) => [s.value, s.label])} onChange={(status) => update({ status })} />
                <Choice label="Responsável" value={String(ticket.assigneeId ?? NONE)} disabled={saving}
                  options={[[NONE, ticket.assigneeName && !ticket.assigneeId ? `${ticket.assigneeName} (HESK)` : 'Sem responsável'], ...(meta?.staff ?? (ticket.assigneeId ? [{ id: ticket.assigneeId, name: ticket.assigneeName ?? '' }] : [])).map((s) => [String(s.id), s.name])]}
                  onChange={(v) => update({ assigneeId: v === NONE ? null : Number(v) })} />
                <Choice label="Prioridade" value={ticket.priority} disabled={saving} options={TICKET_PRIORITIES.map((p) => [p.value, p.label])} onChange={(priority) => update({ priority })} />
                <Choice label="Categoria" value={String(ticket.category?.id ?? NONE)} disabled={saving}
                  options={[[NONE, 'Sem categoria'], ...categories.map((c) => [String(c.id), c.name])]}
                  onChange={(v) => update({ categoryId: v === NONE ? null : Number(v) })} />
                {subjects.length > 0 && (
                  <Choice label="Assunto" value={String(ticket.subject?.id ?? NONE)} disabled={saving}
                    options={[[NONE, 'Sem assunto'], ...subjects.map((s) => [String(s.id), s.name])]}
                    onChange={(v) => update({ subjectId: v === NONE ? null : Number(v) })} />
                )}
              </>
            ) : (
              <>
                <Info label="Responsável" value={ticket.assigneeName ?? 'Ainda não definido'} />
                {ticket.category && <Info label="Categoria" value={ticket.category.name} />}
                {ticket.subject && <Info label="Assunto" value={ticket.subject.name} />}
              </>
            )}
            <hr />
            <Info label="Solicitante" value={ticket.requesterName} hint={ticket.isStaff && !ticket.linked ? 'Chamado antigo sem usuário vinculado' : undefined} />
            {ticket.sectorName && <Info label="Setor" value={ticket.sectorName} />}
            <EmailField email={ticket.contactEmail} disabled={saving} onSave={(contactEmail) => update({ contactEmail }, 'E-mail atualizado')} />
            {ticket.anydesk && <Info label="Anydesk" value={ticket.anydesk} />}
            {ticket.closedAt && <Info label="Resolvido em" value={<TicketDate date={ticket.closedAt} />} />}
            {!closed && !ticket.isStaff && (
              <Button variant="outline" className="w-full" disabled={saving} onClick={() => update({ status: CLOSED_STATUS }, 'Chamado encerrado')}><Check className="mr-2 h-4 w-4" /> Meu problema foi resolvido</Button>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}

const EmailStatus = ({ status }: { status: string }) => (
  <span className={cn(status === 'FAILED' && 'font-medium text-destructive')}> · {status === 'FAILED' ? 'e-mail não enviado' : 'e-mail enviado'}</span>
)

function Info({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5 break-words text-sm">{value}</div>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Choice({ label, value, options, disabled, onChange }: { label: string; value: string; options: string[][]; disabled: boolean; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent className="max-h-80">{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  )
}

function EmailField({ email, disabled, onSave }: { email: string | null; disabled: boolean; onSave: (email: string) => Promise<boolean> }) {
  const [value, setValue] = useState<string | null>(null)
  if (value === null) {
    return (
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><Info label="Avisos por e-mail" value={email ?? 'Não informado'} /></div>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Alterar e-mail" disabled={disabled} onClick={() => setValue(email ?? '')}><Pencil className="h-3.5 w-3.5" /></Button>
      </div>
    )
  }
  return (
    <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); if (await onSave(value)) setValue(null) }}>
      <Label htmlFor="t-email" className="text-xs text-muted-foreground">Avisos por e-mail</Label>
      <Input id="t-email" type="email" required autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="flex gap-2"><Button size="sm" type="submit" disabled={disabled}>Salvar</Button><Button size="sm" type="button" variant="ghost" onClick={() => setValue(null)}>Cancelar</Button></div>
    </form>
  )
}

type BubbleProps = { author: string; date: string; body: string; files: FileInfo[]; legacyFiles: string[]; staff?: boolean; note?: boolean; emailStatus?: string | null }

function Bubble({ author, date, body, files, legacyFiles, staff, note, emailStatus }: BubbleProps) {
  return (
    <article className={cn('rounded-xl border bg-card p-4', staff && !note && 'border-l-4 border-l-primary', note && 'border-dashed border-amber-400 bg-amber-50 dark:border-amber-500/40 dark:bg-amber-500/10')}>
      <header className="mb-2 flex flex-wrap items-center gap-x-2 text-sm">
        <span className="font-semibold">{author}</span>
        {note ? <span className="inline-flex items-center gap-1 text-xs font-medium"><Lock className="h-3 w-3" /> Nota · só administradores</span> : staff && <span className="text-xs text-muted-foreground">Equipe de TI</span>}
        <span className="ml-auto text-xs text-muted-foreground"><TicketDate date={date} />{emailStatus && <EmailStatus status={emailStatus} />}</span>
      </header>
      {note ? <NoteBody body={body} /> : <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{body}</p>}
      {files.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {files.map((f) => f.mimeType.startsWith('image/') ? (
            <a key={f.id} href={`/api/tickets/attachments/${f.id}`} target="_blank" rel="noopener noreferrer" title={f.name}>
              {/* eslint-disable-next-line @next/next/no-img-element -- arquivo privado, servido com a sessão do usuário */}
              <img src={`/api/tickets/attachments/${f.id}`} alt={f.name} loading="lazy" className="h-28 max-w-[220px] rounded-lg border object-cover" />
            </a>
          ) : (
            <a key={f.id} href={`/api/tickets/attachments/${f.id}`} className="inline-flex max-w-full items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted">
              <FileText className="h-4 w-4 shrink-0" /><span className="truncate">{f.name}</span><span className="shrink-0 text-xs text-muted-foreground">{formatSize(f.size)}</span><Download className="h-3.5 w-3.5 shrink-0" />
            </a>
          ))}
        </div>
      )}
      {legacyFiles.length > 0 && <p className="mt-3 break-words text-xs text-muted-foreground">Anexos guardados no sistema antigo: {legacyFiles.join(', ')}</p>}
    </article>
  )
}

function Composer({ ticket, onSent }: { ticket: Ticket; onSent: () => Promise<void> }) {
  const nextStatus = WAITING_STAFF.includes(ticket.status) ? 'RESPONDIDO' : ticket.status
  const [body, setBody] = useState('')
  const [status, setStatus] = useState(nextStatus)
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)
  const closed = ticket.status === CLOSED_STATUS
  // Acompanha a situação do chamado sem perder o texto que está sendo escrito.
  useEffect(() => setStatus(nextStatus), [nextStatus])

  async function send() {
    setSending(true)
    try {
      const { id } = await api<{ id: number }>(`/api/tickets/${ticket.id}/messages`, 'POST', { body, ...(ticket.isStaff ? { status } : {}) })
      const failed = files.length ? await uploadFiles(ticket.id, files, id) : []
      setBody('')
      setFiles([])
      if (failed.length) toast.warning(`Mensagem enviada, mas estes arquivos não foram: ${failed.join(', ')}`, { duration: 10000 })
      else toast.success('Resposta enviada')
      await onSent()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      {ticket.isStaff && <h2 className="text-sm font-semibold">Responder ao solicitante</h2>}
      {closed && !ticket.isStaff && <p className="text-sm text-muted-foreground">Este chamado foi resolvido. Se o problema continuar, responda aqui para reabri-lo.</p>}
      <Textarea
        value={body} rows={4} maxLength={LIMITS.message} disabled={sending} aria-label="Resposta"
        placeholder={ticket.isStaff ? 'Escreva a resposta para o solicitante…' : 'Escreva sua mensagem para a equipe…'}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilePicker files={files} onChange={setFiles} disabled={sending} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {ticket.isStaff && (
            <Select value={status} onValueChange={setStatus} disabled={sending}>
              <SelectTrigger className="w-[220px]" aria-label="Situação após responder"><SelectValue /></SelectTrigger>
              <SelectContent className="max-h-80">{TICKET_STATUSES.filter((s) => s.value !== 'NOVO' || status === 'NOVO').map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <Button onClick={send} disabled={sending || !body.trim()}>{sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enviar resposta</Button>
        </div>
      </div>
    </div>
  )
}
