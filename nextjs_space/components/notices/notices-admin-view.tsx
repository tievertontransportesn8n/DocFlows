'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, ChevronDown, Circle, Megaphone, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  MESSAGE_MAX, NOTICE_TYPES, NoticeTarget, NoticeType, SentNotice, TITLE_MAX, formatDateTime, noticeType,
} from '@/lib/notices'
import { toLocalInput } from '@/lib/reminders'

type Audience = 'ONLINE' | 'USERS'

const DURATIONS = [
  { label: '+30min', ms: 30 * 60_000 },
  { label: '+1h', ms: 60 * 60_000 },
  { label: '+4h', ms: 4 * 60 * 60_000 },
  { label: '+1 dia', ms: 24 * 60 * 60_000 },
]

export function NoticesAdminView() {
  const [targets, setTargets] = useState<NoticeTarget[]>([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [sent, setSent] = useState<SentNotice[]>([])

  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [type, setType] = useState<NoticeType>('INFO')
  const [audience, setAudience] = useState<Audience>('USERS')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [search, setSearch] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [sending, setSending] = useState(false)
  const [open, setOpen] = useState<number | null>(null)

  const loadTargets = useCallback(async () => {
    const res = await fetch('/api/notices/targets', { cache: 'no-store' })
    if (!res.ok) return
    const d = await res.json()
    setTargets(d.targets)
    setIsAdmin(d.isAdmin)
  }, [])

  const loadSent = useCallback(async () => {
    const res = await fetch('/api/notices', { cache: 'no-store' })
    if (res.ok) setSent((await res.json()).items)
  }, [])

  useEffect(() => {
    loadTargets()
    loadSent()
    // Quem está logado e as confirmações mudam o tempo todo.
    const t = setInterval(() => { if (!document.hidden) { loadTargets(); loadSent() } }, 20_000)
    return () => clearInterval(t)
  }, [loadTargets, loadSent])

  useEffect(() => { if (isAdmin) setAudience('ONLINE') }, [isAdmin])

  const onlineCount = targets.filter((t) => t.online).length
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? targets.filter((t) => t.name.toLowerCase().includes(q) || (t.sectorName ?? '').toLowerCase().includes(q)) : targets
  }, [targets, search])

  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const recipientCount = audience === 'ONLINE' ? onlineCount : selected.size
  const canSubmit = title.trim() && message.trim() && recipientCount > 0 && !sending

  async function send() {
    setSending(true)
    try {
      const res = await fetch('/api/notices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, message, type, audience, userIds: [...selected],
          endsAt: endsAt ? new Date(endsAt).toISOString() : null,
        }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) return toast.error(d.error ?? 'Não foi possível enviar o aviso.')
      toast.success(`Aviso enviado para ${d.recipients} usuário(s).`)
      setTitle(''); setMessage(''); setSelected(new Set()); setEndsAt(''); setType('INFO')
      loadSent()
    } finally {
      setSending(false)
    }
  }

  async function close(id: number) {
    if (!confirm('Encerrar este aviso agora? Ele some da central de todos os destinatários.')) return
    const res = await fetch(`/api/notices/${id}/close`, { method: 'POST' })
    if (res.ok) { toast.success('Aviso encerrado.'); loadSent() } else toast.error('Não foi possível encerrar o aviso.')
  }

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary"><Megaphone className="h-5 w-5" /></div>
        <div>
          <h1 className="font-display text-2xl font-semibold leading-tight">Central de avisos</h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin ? 'Envie recados para todos os usuários logados ou para pessoas específicas.' : 'Envie recados para pessoas do seu setor.'}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Novo aviso */}
        <section className="space-y-4 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Novo aviso</h2>

          <div className="space-y-1.5">
            <Label htmlFor="notice-type">Tipo</Label>
            <Select value={type} onValueChange={(v) => setType(v as NoticeType)}>
              <SelectTrigger id="notice-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {NOTICE_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    <span className="flex items-center gap-2">
                      <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', t.bar)} /> {t.label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="n-title">Título</Label>
            <Input id="n-title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Sistema indisponível" />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="n-msg">Mensagem</Label>
            <Textarea id="n-msg" rows={4} value={message} maxLength={MESSAGE_MAX} onChange={(e) => setMessage(e.target.value)} placeholder="Ex.: O sistema ficará indisponível por 10 minutos para manutenção." />
            <p className="text-right text-xs text-muted-foreground">{message.length}/{MESSAGE_MAX}</p>
          </div>

          <div className="space-y-1.5">
            <Label>Exibir até</Label>
            <div className="flex flex-wrap items-center gap-2">
              {DURATIONS.map((d) => (
                <Button key={d.label} type="button" size="sm" variant="outline" onClick={() => setEndsAt(toLocalInput(Date.now() + d.ms))}>{d.label}</Button>
              ))}
              <Input type="datetime-local" className="w-auto" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} aria-label="Data e hora de encerramento" />
              {endsAt && <Button type="button" size="sm" variant="ghost" onClick={() => setEndsAt('')}>Limpar</Button>}
            </div>
            <p className="text-xs text-muted-foreground">{endsAt ? 'O aviso sai da central sozinho nesse horário.' : 'Sem prazo: fica na central até você encerrar ou o usuário confirmar.'}</p>
          </div>

          <div className="space-y-2">
            <Label>Destinatários</Label>
            {isAdmin && (
              <div className="flex gap-2">
                <Button type="button" size="sm" variant={audience === 'ONLINE' ? 'default' : 'outline'} onClick={() => setAudience('ONLINE')}>
                  Todos logados agora ({onlineCount})
                </Button>
                <Button type="button" size="sm" variant={audience === 'USERS' ? 'default' : 'outline'} onClick={() => setAudience('USERS')}>Escolher usuários</Button>
              </div>
            )}
            {audience === 'ONLINE' ? (
              <p className="text-xs text-muted-foreground">
                Recebem só os usuários logados neste momento ({onlineCount}). Administradores não recebem.
              </p>
            ) : (
              <div className="rounded-md border">
                <div className="flex items-center gap-2 border-b p-2">
                  <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar nome ou setor" className="h-8" />
                  <Button type="button" size="sm" variant="ghost" onClick={() => setSelected((s) => new Set([...s, ...filtered.map((t) => t.id)]))}>Todos</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Limpar</Button>
                </div>
                <ul className="max-h-56 overflow-y-auto p-1">
                  {filtered.length === 0 && <li className="p-3 text-center text-sm text-muted-foreground">Nenhum usuário encontrado.</li>}
                  {filtered.map((t) => (
                    <li key={t.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent">
                        <Checkbox checked={selected.has(t.id)} onCheckedChange={() => toggle(t.id)} />
                        <span className="flex-1 truncate">{t.name}</span>
                        {t.sectorName && <span className="truncate text-xs text-muted-foreground">{t.sectorName}</span>}
                        <span className={cn('h-2 w-2 shrink-0 rounded-full', t.online ? 'bg-emerald-500' : 'bg-muted-foreground/30')} title={t.online ? 'Logado agora' : 'Offline'} />
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {audience === 'USERS' && <p className="text-xs text-muted-foreground">{selected.size} selecionado(s). Quem estiver offline vê o aviso ao entrar.</p>}
          </div>

          <Button className="w-full gap-2" disabled={!canSubmit} onClick={send}>
            <Send className="h-4 w-4" /> Enviar para {recipientCount} usuário(s)
          </Button>
        </section>

        {/* Enviados */}
        <section className="space-y-3">
          <h2 className="font-semibold">Enviados</h2>
          {sent.length === 0 && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nenhum aviso enviado ainda.</p>}
          {sent.map((n) => {
            const t = noticeType(n.type)
            const expanded = open === n.id
            return (
              <article key={n.id} className="overflow-hidden rounded-xl border bg-card">
                <div className="flex">
                  <span className={cn('w-1 shrink-0', t.bar)} />
                  <div className="min-w-0 flex-1 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{n.title}</h3>
                      <Badge variant={n.status === 'ATIVO' ? 'default' : 'secondary'}>{n.status === 'ATIVO' ? 'Ativo' : n.status === 'EXPIRADO' ? 'Expirado' : 'Encerrado'}</Badge>
                    </div>
                    <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-muted-foreground">{n.message}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t.label} · {n.authorName} · {formatDateTime(n.createdAt)}
                      {n.endsAt && <> · até {formatDateTime(n.endsAt)}</>}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <button type="button" onClick={() => setOpen(expanded ? null : n.id)} className="flex items-center gap-1 text-xs text-primary hover:underline" aria-expanded={expanded}>
                        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', !expanded && '-rotate-90')} />
                        {n.read}/{n.total} confirmaram
                      </button>
                      {n.status === 'ATIVO' && (
                        <Button size="sm" variant="ghost" className="ml-auto h-7 gap-1 text-destructive hover:text-destructive" onClick={() => close(n.id)}>
                          <X className="h-3.5 w-3.5" /> Encerrar agora
                        </Button>
                      )}
                    </div>
                    {expanded && (
                      <ul className="mt-2 space-y-1 border-t pt-2">
                        {n.recipients.map((r) => (
                          <li key={r.id} className="flex items-center gap-2 text-xs">
                            {r.readAt ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Circle className="h-3.5 w-3.5 text-muted-foreground" />}
                            <span className="flex-1 truncate">{r.name}</span>
                            <span className="text-muted-foreground">{r.readAt ? formatDateTime(r.readAt) : 'não confirmou'}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </article>
            )
          })}
        </section>
      </div>
    </div>
  )
}
