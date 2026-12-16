'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Info as InfoIcon, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { ChatComposer, ChatMessages, type ChatFile, type ChatMessage } from '@/components/tickets/ticket-chat'
import { NoteForm } from '@/components/tickets/note'
import { api, StatusPill, TicketDate } from '@/components/tickets/ticket-ui'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { CLOSED_STATUS, TICKET_PRIORITIES, TICKET_STATUSES } from '@/lib/tickets'

type Ticket = {
  id: number; legacyCode: string | null; title: string; description: string; summary: string | null; status: string; priority: string
  category: Option | null; subject: Option | null; sectorName: string | null; requesterName: string; contactEmail: string | null
  anydesk: string | null; assigneeId: number | null; assigneeName: string | null; legacyFiles: string[]; createdAt: string
  closedAt: string | null; linked: boolean; isStaff: boolean; isRequester: boolean; messages: ChatMessage[]; attachments: ChatFile[]
}
type Option = { id: number; name: string }
type Meta = { categories: (Option & { subjects: Option[] })[]; staff: { id: number; name: string }[] }

const NONE = '@none'
const POLL_MS = 5_000

export function TicketDetail({ id }: { id: string }) {
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [meta, setMeta] = useState<Meta | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [writingNote, setWritingNote] = useState(false)
  const request = useRef(0)

  const load = useCallback(async () => {
    // Uma resposta atrasada não pode apagar da tela a mensagem que acabou de ser enviada.
    const current = ++request.current
    try {
      const data = await api<Ticket>(`/api/tickets/${id}`)
      if (current === request.current) { setTicket(data); setError('') }
    } catch (e: any) {
      if (current === request.current) setError(e.message)
    }
  }, [id])

  useEffect(() => {
    load()
    const refresh = () => { if (!document.hidden) load() }
    const timer = setInterval(refresh, POLL_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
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

  const details = (
    <div className="space-y-5 p-5">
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
      {ticket.summary && <Info label="Resumo" value={ticket.summary} />}
    </div>
  )

  return (
    <div className="flex h-full flex-col">
      <Topbar />
      <div className="mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col p-3 sm:p-6">
        <Link href="/chamados" className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Chamados</Link>
        <div className="mb-4 mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="line-clamp-2 break-words font-display text-xl font-bold tracking-tight sm:text-2xl" title={ticket.title}>{ticket.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">#{ticket.id}{ticket.legacyCode && ` · ${ticket.legacyCode}`} · aberto em <TicketDate date={ticket.createdAt} /></p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusPill value={ticket.status} />
            {!closed && <Button disabled={saving} onClick={() => setConfirmClose(true)}><Check className="mr-2 h-4 w-4" /> Problema resolvido</Button>}
            <Sheet>
              <SheetTrigger asChild><Button variant="outline" size="icon" className="lg:hidden" aria-label="Dados do chamado"><InfoIcon className="h-5 w-5" /></Button></SheetTrigger>
              <SheetContent side="right" className="w-[320px] overflow-y-auto p-0 pt-6" aria-describedby={undefined}>
                <SheetTitle className="px-5">Dados do chamado</SheetTitle>
                {details}
              </SheetContent>
            </Sheet>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 gap-6">
          <section aria-label="Conversa do chamado" className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
            <ChatMessages
              messages={[
                { id: 0, kind: 'REPLY', authorName: ticket.requesterName, fromStaff: false, own: ticket.isRequester, mine: ticket.isRequester, body: ticket.description, legacyFiles: ticket.legacyFiles, createdAt: ticket.createdAt, attachments: ticket.attachments },
                ...ticket.messages,
              ]}
            />

            <footer className="border-t px-3 py-2 sm:px-4">
              {ticket.isStaff && (
                <div className="mb-2 flex gap-1">
                  <Button size="sm" variant={writingNote ? 'ghost' : 'secondary'} aria-pressed={!writingNote} onClick={() => setWritingNote(false)}>Mensagem</Button>
                  <Button size="sm" variant={writingNote ? 'secondary' : 'ghost'} aria-pressed={writingNote} onClick={() => setWritingNote(true)}>Nota interna</Button>
                </div>
              )}
              {/* Os dois campos continuam montados: alternar entre eles não perde o que foi escrito. */}
              {ticket.isStaff && <div className={writingNote ? 'max-h-[45vh] overflow-y-auto' : 'hidden'}><NoteForm ticketId={ticket.id} onSaved={load} /></div>}
              <div className={writingNote ? 'hidden' : undefined}>
                {closed ? (
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 py-2 text-center text-sm text-muted-foreground">
                    <span>Este chamado foi resolvido e a conversa está encerrada.</span>
                    {!ticket.isStaff && <Button asChild size="sm" variant="outline"><Link href="/chamados/novo"><Plus className="mr-1.5 h-4 w-4" /> Abrir novo chamado</Link></Button>}
                  </div>
                ) : <ChatComposer ticketId={ticket.id} onSent={load} />}
              </div>
            </footer>
          </section>

          <aside aria-label="Dados do chamado" className="hidden max-h-full w-[300px] shrink-0 self-start overflow-y-auto rounded-xl border bg-card lg:block">{details}</aside>
        </div>
      </div>

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Encerrar este chamado?</AlertDialogTitle>
            <AlertDialogDescription>
              {ticket.isStaff
                ? 'O solicitante será avisado e a conversa ficará encerrada. Se precisar corrigir, mude a situação nos dados do chamado.'
                : 'Um chamado resolvido não pode ser reaberto. Se o problema voltar, será preciso abrir um novo.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => update({ status: CLOSED_STATUS }, 'Chamado encerrado')}>Encerrar chamado</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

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
