'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, Copy, Download, Landmark, MessageSquare, Plus, RefreshCw, Search, Upload, X, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { Amount, api, FileField, formatSize, PaymentDate, PaymentStatusPill } from '@/components/payments/payment-ui'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
  attachmentKindLabel, CANCELLED_STATUS, formatPixKey, NEEDS_REASON, PAYMENT_LIMITS, PAYMENT_STATUSES, paymentStatusInfo, pixKeyTypeLabel,
} from '@/lib/payments'

type CostCenter = { id: number; name: string }
type Event = { id: number; kind: string; status: string | null; body: string | null; authorName: string; fromAgent: boolean; createdAt: string }
type File_ = { id: number; kind: string; name: string; size: number; mimeType: string; uploadedByName: string; createdAt: string }
type Payment = {
  id: number; method: string; pixKeyType: string | null; pixKey: string | null; payee: string | null; amount: number; notes: string
  hasInvoice: boolean; authorizedBy: string; status: string; requesterName: string; sectorName: string | null; handlerName: string | null
  createdAt: string; finishedAt: string | null; costCenter: CostCenter | null; isAgent: boolean; isRequester: boolean; canCancel: boolean; canComment: boolean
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
              <Info label="Centro de custo" value={payment.costCenter?.name ?? 'Não atribuído'} />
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
                        {e.kind === 'CREATED' ? 'abriu o pedido' : e.kind === 'STATUS' ? 'mudou a situação para'
                          : e.kind === 'COSTCENTER' ? (e.body ? 'atribuiu o centro de custo' : 'removeu o centro de custo') : 'comentou'}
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
            {payment.isAgent && <CostCenterForm current={payment.costCenter} disabled={saving}
              onAssign={(costCenterId, done) => patch({ action: 'costCenter', costCenterId }, done)} />}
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

/**
 * Centro de custo do pedido (só a equipe de pagamentos). A busca mostra os cadastrados;
 * quando o nome digitado não existe, oferece cadastrar o novo e já atribuí-lo ao pedido.
 */
function CostCenterForm({ current, disabled, onAssign }: {
  current: CostCenter | null; disabled: boolean; onAssign: (id: number | null, done: string) => Promise<boolean>
}) {
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<CostCenter[]>([])
  const [exact, setExact] = useState<CostCenter | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [confirmName, setConfirmName] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const typed = query.replace(/\s+/g, ' ').trim()

  useEffect(() => {
    if (!open) return
    let stale = false
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const data = await api<{ items: CostCenter[]; exact: CostCenter | null }>(`/api/payments/cost-centers?q=${encodeURIComponent(typed)}`)
        if (!stale) { setItems(data.items); setExact(data.exact) }
      } catch (e: any) {
        if (!stale) toast.error(e.message)
      } finally {
        if (!stale) setLoading(false)
      }
    }, 250)
    return () => { stale = true; clearTimeout(t) }
  }, [typed, open])

  async function choose(c: CostCenter) {
    setOpen(false)
    if (c.id === current?.id) { setQuery(''); return }
    if (await onAssign(c.id, `Centro de custo: ${c.name}`)) setQuery('')
  }

  async function create() {
    if (!confirmName) return
    setCreating(true)
    try {
      const created = await api<CostCenter & { existed: boolean }>('/api/payments/cost-centers', 'POST', { name: confirmName })
      setConfirmName(null)
      if (await onAssign(created.id, created.existed ? `Centro de custo: ${created.name}` : `Centro de custo cadastrado: ${created.name}`)) setQuery('')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setCreating(false)
    }
  }

  const canCreate = typed.length >= 2 && !exact && !loading
  return (
    <section aria-label="Centro de custo" className="space-y-3 rounded-xl border bg-card p-5">
      <h2 className="flex items-center gap-2 font-display text-base font-semibold"><Landmark className="h-4 w-4 text-muted-foreground" /> Centro de custo</h2>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className={cn('min-w-0 break-words', !current && 'text-muted-foreground')}>{current ? <>Atual: <strong className="font-semibold">{current.name}</strong></> : 'Ainda não atribuído.'}</span>
        {current && <Button variant="ghost" size="sm" className="h-7 shrink-0 px-2" disabled={disabled} onClick={() => onAssign(null, 'Centro de custo removido')}><X className="mr-1 h-3.5 w-3.5" /> Remover</Button>}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} disabled={disabled} maxLength={PAYMENT_LIMITS.costCenter} aria-label="Buscar centro de custo" placeholder={current ? 'Trocar centro de custo…' : 'Buscar centro de custo…'}
          className="pl-9" role="combobox" aria-expanded={open} aria-controls="cost-center-options" autoComplete="off"
          onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setOpen(false); return }
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (exact) choose(exact)
            else if (items.length === 1 && typed) choose(items[0])
            else if (canCreate) setConfirmName(typed)
          }} />
        {open && (
          <ul id="cost-center-options" role="listbox" className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-md border bg-popover p-1 text-sm shadow-md">
            {loading && items.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">Buscando…</li>}
            {items.map((c) => (
              <li key={c.id} role="option" aria-selected={c.id === current?.id}>
                <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(c)}>
                  <Check className={cn('h-3.5 w-3.5 shrink-0', c.id === current?.id ? 'opacity-100' : 'opacity-0')} />
                  <span className="min-w-0 break-words">{c.name}</span>
                </button>
              </li>
            ))}
            {!loading && items.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">{typed ? 'Nenhum centro de custo encontrado.' : 'Nenhum centro de custo cadastrado.'}</li>}
            {canCreate && (
              <li className="mt-1 border-t pt-1">
                <button type="button" className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left font-medium text-primary hover:bg-muted" onMouseDown={(e) => e.preventDefault()} onClick={() => { setOpen(false); setConfirmName(typed) }}>
                  <Plus className="h-3.5 w-3.5 shrink-0" /> <span className="min-w-0 break-words">Cadastrar “{typed}”</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </div>

      <AlertDialog open={confirmName !== null} onOpenChange={(o) => { if (!o && !creating) setConfirmName(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cadastrar novo centro de custo?</AlertDialogTitle>
            <AlertDialogDescription>
              “{confirmName}” não está cadastrado. Ele será gravado e ficará disponível para todos os pedidos de pagamento, e já será atribuído a este pedido.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={creating}>Não cadastrar</AlertDialogCancel>
            <AlertDialogAction disabled={creating} onClick={(e) => { e.preventDefault(); create() }}>{creating ? 'Cadastrando…' : 'Cadastrar e atribuir'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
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
