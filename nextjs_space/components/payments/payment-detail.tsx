'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Copy, Download, MessageSquare, RefreshCw, Upload, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { Amount, api, FileField, formatSize, PaymentDate, PaymentStatusPill } from '@/components/payments/payment-ui'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
  attachmentKindLabel, CANCELLED_STATUS, formatPixKey, NEEDS_REASON, PAYMENT_LIMITS, PAYMENT_STATUSES, paymentStatusInfo, pixKeyTypeLabel,
} from '@/lib/payments'

type Event = { id: number; kind: string; status: string | null; body: string | null; authorName: string; fromAgent: boolean; createdAt: string }
type File_ = { id: number; kind: string; name: string; size: number; mimeType: string; uploadedByName: string; createdAt: string }
type Payment = {
  id: number; method: string; pixKeyType: string | null; pixKey: string | null; payee: string | null; amount: number; notes: string
  hasInvoice: boolean; authorizedBy: string; status: string; requesterName: string; sectorName: string | null; handlerName: string | null
  createdAt: string; finishedAt: string | null; isAgent: boolean; isRequester: boolean; canCancel: boolean; canComment: boolean
  events: Event[]; attachments: File_[]
}

const POLL_MS = 15_000

export function PaymentDetail({ id }: { id: string }) {
  const [payment, setPayment] = useState<Payment | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const request = useRef(0)

  const load = useCallback(async () => {
    const current = ++request.current
    try {
      const data = await api<Payment>(`/api/payments/${id}`)
      if (current === request.current) { setPayment(data); setError('') }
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

  async function patch(body: Record<string, unknown>, done: string) {
    setSaving(true)
    try {
      await api(`/api/payments/${id}`, 'PATCH', body)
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

  if (!payment) {
    return (
      <div>
        <Topbar />
        <div className="mx-auto max-w-[1100px] space-y-4 p-6">
          {error
            ? <><p className="text-sm text-destructive">{error}</p><Button asChild variant="outline"><Link href="/pagamentos">Voltar aos pagamentos</Link></Button></>
            : <><Skeleton className="h-8 w-1/2" /><Skeleton className="h-40 w-full" /></>}
        </div>
      </div>
    )
  }

  // O título é quem abriu o pedido; o favorecido aparece nos dados do pagamento.
  const title = payment.requesterName

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1200px] space-y-5 p-3 sm:p-6">
        <Link href="/pagamentos" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Pagamentos</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 basis-72">
            <h1 className="break-words font-display text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">#{payment.id} · {payment.method === 'BOLETO' ? 'Boleto' : 'PIX'} · aberto em <PaymentDate date={payment.createdAt} /></p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Amount value={payment.amount} className="text-xl font-semibold" />
            <PaymentStatusPill value={payment.status} />
            {payment.canCancel && <Button variant="outline" disabled={saving} onClick={() => setConfirmCancel(true)}><XCircle className="mr-2 h-4 w-4" /> Cancelar pedido</Button>}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <section aria-label="Dados do pagamento" className="grid gap-x-6 gap-y-4 rounded-xl border bg-card p-5 sm:grid-cols-2">
              {payment.method === 'PIX' && (
                <>
                  <Info label="Tipo da chave" value={pixKeyTypeLabel(payment.pixKeyType)} />
                  <Info label="Chave PIX" value={
                    <span className="inline-flex items-center gap-1">
                      <span className="break-all font-mono">{formatPixKey(payment.pixKeyType, payment.pixKey)}</span>
                      <Button variant="ghost" size="icon" className="h-7 w-7" aria-label="Copiar chave PIX" title="Copiar chave PIX"
                        onClick={() => navigator.clipboard?.writeText(payment.pixKey ?? '').then(() => toast.success('Chave copiada'), () => toast.error('Não foi possível copiar.'))}>
                        <Copy className="h-3.5 w-3.5" />
                      </Button>
                    </span>
                  } />
                </>
              )}
              <Info label="Favorecido" value={payment.payee || 'Não informado'} />
              <Info label="Valor" value={<Amount value={payment.amount} />} />
              <Info label="Nota fiscal" value={payment.hasInvoice ? 'Tem nota' : 'Não tem nota'} />
              <Info label="Autorizado por" value={payment.authorizedBy} />
              <div className="sm:col-span-2"><Info label="Observação" value={<span className="whitespace-pre-wrap">{payment.notes}</span>} /></div>
              <hr className="sm:col-span-2" />
              <Info label="Solicitante" value={payment.requesterName} />
              {payment.sectorName && <Info label="Setor" value={payment.sectorName} />}
              <Info label="Atendido por" value={payment.handlerName ?? 'Ainda não atendido'} />
              {payment.finishedAt && <Info label="Finalizado em" value={<PaymentDate date={payment.finishedAt} />} />}
            </section>

            <section aria-label="Histórico" className="rounded-xl border bg-card">
              <h2 className="border-b px-5 py-3 font-display text-base font-semibold">Histórico</h2>
              <ol className="divide-y">
                {payment.events.map((e) => (
                  <li key={e.id} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                      <span className="font-medium">{e.authorName}</span>
                      {e.fromAgent && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">Financeiro</span>}
                      <span className="text-muted-foreground">
                        {e.kind === 'CREATED' ? 'abriu o pedido' : e.kind === 'STATUS' ? 'mudou a situação para' : 'comentou'}
                      </span>
                      {e.kind === 'STATUS' && e.status && <PaymentStatusPill value={e.status} />}
                      <PaymentDate date={e.createdAt} className="ml-auto text-xs text-muted-foreground" />
                    </div>
                    {e.body && <p className="mt-1.5 whitespace-pre-wrap break-words text-sm">{e.body}</p>}
                  </li>
                ))}
              </ol>
              {payment.canComment && <CommentForm disabled={saving} hint={payment.status === 'AGUARDANDO_INFO' && !payment.isAgent ? 'Ao responder, o pedido volta para análise.' : undefined}
                onSend={(comment) => patch({ action: 'comment', comment }, 'Comentário enviado')} />}
            </section>
          </div>

          <div className="space-y-5">
            {payment.isAgent && <StatusForm status={payment.status} disabled={saving} onSave={(status, comment) => patch({ action: 'status', status, comment }, 'Situação atualizada')} />}
            <Files payment={payment} onChanged={load} title="Anexos do solicitante" empty="Nenhum anexo."
              show={(k) => k !== 'COMPROVANTE'} kinds={['NOTA', 'OUTRO']}
              canUpload={payment.isRequester && !paymentStatusInfo(payment.status).final} />
            <Files payment={payment} onChanged={load} title="Comprovante de pagamento" empty="Ainda sem comprovante."
              show={(k) => k === 'COMPROVANTE'} kinds={['COMPROVANTE']} canUpload={payment.isAgent} />
          </div>
        </div>
      </div>

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar este pedido?</AlertDialogTitle>
            <AlertDialogDescription>O financeiro deixa de analisar o pedido. Um pedido cancelado não pode ser reaberto; se precisar, abra um novo.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => patch({ action: 'cancel' }, 'Pedido cancelado')}>Cancelar pedido</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-0.5 break-words text-sm">{value}</div>
    </div>
  )
}

function CommentForm({ disabled, hint, onSend }: { disabled: boolean; hint?: string; onSend: (comment: string) => Promise<boolean> }) {
  const [text, setText] = useState('')
  return (
    <form className="space-y-2 border-t p-4" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && await onSend(text)) setText('') }}>
      <Label htmlFor="pay-comment">Comentário</Label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <Textarea id="pay-comment" rows={3} value={text} maxLength={PAYMENT_LIMITS.comment} disabled={disabled} onChange={(e) => setText(e.target.value)} />
      <div className="flex justify-end"><Button type="submit" size="sm" disabled={disabled || !text.trim()}><MessageSquare className="mr-1.5 h-4 w-4" /> Enviar comentário</Button></div>
    </form>
  )
}

function StatusForm({ status, disabled, onSave }: { status: string; disabled: boolean; onSave: (status: string, comment: string) => Promise<boolean> }) {
  const [next, setNext] = useState('')
  const [comment, setComment] = useState('')
  const needsReason = NEEDS_REASON.includes(next)
  const options = PAYMENT_STATUSES.filter((s) => s.value !== status && s.value !== CANCELLED_STATUS)
  return (
    <form className="space-y-3 rounded-xl border bg-card p-5" onSubmit={async (e) => {
      e.preventDefault()
      if (await onSave(next, comment)) { setNext(''); setComment('') }
    }}>
      <h2 className="font-display text-base font-semibold">Situação do pagamento</h2>
      <p className="text-sm text-muted-foreground">Atual: {paymentStatusInfo(status).label}</p>
      <div className="space-y-1.5">
        <Label htmlFor="pay-status">Mudar para</Label>
        <Select value={next} onValueChange={setNext} disabled={disabled}>
          <SelectTrigger id="pay-status"><SelectValue placeholder="Escolha a nova situação" /></SelectTrigger>
          <SelectContent>{options.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {next && (
        <div className="space-y-1.5">
          <Label htmlFor="pay-status-comment">{needsReason ? 'Motivo (obrigatório)' : 'Comentário (opcional)'}</Label>
          <Textarea id="pay-status-comment" rows={3} value={comment} maxLength={PAYMENT_LIMITS.comment} disabled={disabled} onChange={(e) => setComment(e.target.value)}
            placeholder={next === 'AGUARDANDO_INFO' ? 'O que falta para seguir com o pagamento?' : next === 'RECUSADO' ? 'Por que o pagamento foi recusado?' : undefined} />
        </div>
      )}
      <Button type="submit" className="w-full" disabled={disabled || !next || (needsReason && comment.trim().length < 3)}><RefreshCw className="mr-2 h-4 w-4" /> Atualizar situação</Button>
    </form>
  )
}

/**
 * Uma caixa de arquivos. A tela tem duas: os anexos do solicitante (boleto, nota, outros)
 * e o comprovante de pagamento, que só o atendente envia.
 */
function Files({ payment, onChanged, title, empty, show, kinds, canUpload }: {
  payment: Payment; onChanged: () => Promise<void>; title: string; empty: string
  show: (kind: string) => boolean; kinds: string[]; canUpload: boolean
}) {
  const list = payment.attachments.filter((f) => show(f.kind))
  const id = kinds[0].toLowerCase()
  const [kind, setKind] = useState(kinds[0])
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)

  async function send() {
    setSending(true)
    const failed: string[] = []
    for (const file of files) {
      const form = new FormData()
      form.set('kind', kind)
      form.set('file', file)
      try { await api(`/api/payments/${payment.id}/attachments`, 'POST', form) } catch (e: any) { failed.push(`${file.name}: ${e.message}`) }
    }
    setSending(false)
    setFiles([])
    await onChanged()
    if (failed.length) toast.error(failed.join('\n'))
    else toast.success('Arquivo enviado')
  }

  return (
    <section aria-label={title} className="rounded-xl border bg-card p-5">
      <h2 className="font-display text-base font-semibold">{title}</h2>
      {list.length === 0 && <p className="mt-2 text-sm text-muted-foreground">{empty}</p>}
      <ul className="mt-3 space-y-2">
        {list.map((f) => (
          <li key={f.id}>
            <a href={`/api/payments/attachments/${f.id}`} target="_blank" rel="noopener" className="flex items-center gap-3 rounded-lg border p-2.5 text-sm transition-colors hover:bg-muted/60">
              <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" title={f.name}>{f.name}</span>
                <span className="block text-xs text-muted-foreground">{attachmentKindLabel(f.kind)} · {formatSize(f.size)} · {f.uploadedByName}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {canUpload && (
        <div className={cn('mt-4 space-y-2 border-t pt-4')}>
          <Label htmlFor={`pay-file-${id}`}>{kinds.length > 1 ? 'Enviar arquivo' : 'Enviar comprovante'}</Label>
          {kinds.length > 1 && (
            <Select value={kind} onValueChange={setKind} disabled={sending}>
              <SelectTrigger aria-label="Tipo do arquivo"><SelectValue /></SelectTrigger>
              <SelectContent>{kinds.map((k) => <SelectItem key={k} value={k}>{attachmentKindLabel(k)}</SelectItem>)}</SelectContent>
            </Select>
          )}
          <FileField id={`pay-file-${id}`} files={files} max={5} disabled={sending} onChange={setFiles} />
          {files.length > 0 && <Button size="sm" className="w-full" disabled={sending} loading={sending} onClick={send}><Upload className="mr-1.5 h-4 w-4" /> Enviar</Button>}
        </div>
      )}
    </section>
  )
}
