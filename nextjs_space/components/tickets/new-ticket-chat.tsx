'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Headset, Loader2, Pencil, SendHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { EmailDialog } from '@/components/profile/email-form'
import { Topbar } from '@/components/layout/topbar'
import { api, FilePicker, uploadFiles } from '@/components/tickets/ticket-ui'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { guessCategory, IMPACT_OPTIONS, isEmail, LIMITS, summarize } from '@/lib/tickets'
import { suggestTitle } from '@/lib/ticket-title'

type Meta = { name: string; email: string | null; sector: string | null; anydesk: string | null; lastEmail: string | null; lastSector: string | null; sectors: string[]; categories: { id: number; name: string; subjects: { id: number; name: string }[] }[] }
type Key = 'sector' | 'email' | 'problem' | 'title' | 'impact'
type Answers = Record<Key, string>

type Step = {
  key: Key
  ask: string
  /** Já veio do cadastro: não é perguntado. */
  known?: (meta: Meta) => boolean
  options?: (meta: Meta) => string[]
  /** Aceita só as opções, sem texto livre. */
  fixed?: boolean
  long?: boolean
  placeholder?: string
  check?: (value: string) => string | null
}

const ALL_STEPS: Step[] = [
  {
    key: 'sector',
    ask: 'De qual setor você é?',
    known: (m) => !!m.sector,
    options: (m) => (m.lastSector ? [m.lastSector, ...m.sectors.filter((s) => s !== m.lastSector)] : m.sectors),
    placeholder: 'Escolha acima ou escreva o setor',
    check: (v) => (v.length > LIMITS.sector ? 'O nome do setor é muito longo.' : null),
  },
  {
    key: 'email',
    known: (m) => !!m.email,
    ask: 'Para qual e-mail enviamos as respostas e o andamento do chamado?',
    options: (m) => (m.lastEmail ? [m.lastEmail] : []),
    placeholder: 'nome@empresa.com.br',
    check: (v) => (isEmail(v) ? null : 'Esse e-mail não parece válido. Confira e tente de novo.'),
  },
  {
    key: 'problem',
    ask: 'Descreva o seu problema ou solicitação de forma clara e detalhada. Informe o sistema ou equipamento envolvido, o que você estava fazendo e, se houver, a mensagem de erro exibida.',
    long: true,
    placeholder: 'Ex.: A impressora do faturamento não imprime desde hoje cedo. Ao enviar o documento, aparece a mensagem…',
    check: (v) => (v.length < 10 ? 'Conte um pouco mais para a equipe entender.' : v.length > LIMITS.description ? 'O texto é muito longo.' : null),
  },
  {
    // Perguntado só quando o relato não permite gerar o assunto (ver suggestTitle).
    key: 'title',
    ask: 'Em poucas palavras, qual é o assunto do chamado?',
    placeholder: 'Ex.: Impressora do faturamento não imprime',
    check: (v) => (v.length < 3 ? 'Escreva um pouco mais.' : v.length > LIMITS.title ? `Use até ${LIMITS.title} caracteres.` : null),
  },
  { key: 'impact', ask: 'E quanto isso atrapalha o seu trabalho?', options: () => IMPACT_OPTIONS.map((o) => o.label), fixed: true },
]
const EMPTY: Answers = { sector: '', email: '', problem: '', title: '', impact: '' }
const NO_CATEGORY = '@none'
const NO_SUBJECT = '@none'

function Bot({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"><Headset className="h-4 w-4" /></span>
      <div className="max-w-[85%] rounded-2xl rounded-tl-sm border bg-card px-4 py-2.5 text-sm leading-relaxed">{children}</div>
    </div>
  )
}

/** Abertura de chamado em forma de conversa: uma pergunta por vez e uma revisão no final. */
export function NewTicketChat() {
  const router = useRouter()
  const [meta, setMeta] = useState<Meta | null>(null)
  const [loadError, setLoadError] = useState('')
  const [answers, setAnswers] = useState<Answers>(EMPTY)
  const [step, setStep] = useState(0)
  /** O assunto em answers.title foi gerado do relato, e não escrito pela pessoa. */
  const [autoTitle, setAutoTitle] = useState(false)
  /** Ao corrigir uma resposta, a conversa volta direto para a revisão. */
  const [reviewing, setReviewing] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [category, setCategory] = useState(NO_CATEGORY)
  const [subject, setSubject] = useState(NO_SUBJECT)
  const [confirmNoFile, setConfirmNoFile] = useState(false)
  const [anydesk, setAnydesk] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [sending, setSending] = useState(false)
  const [steps, setSteps] = useState<Step[]>([])
  const [editingEmail, setEditingEmail] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const field = useRef<any>(null)

  const done = step >= steps.length
  const current = steps[step]

  useEffect(() => {
    api<Meta>('/api/tickets/meta').then((m) => {
      setSteps(ALL_STEPS.filter((s) => !s.known?.(m)))
      setAnydesk(m.anydesk ?? '')
      setMeta(m)
    }).catch((e) => setLoadError(e.message))
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
    field.current?.focus()
  }, [step, meta])

  function answer(raw: string) {
    const value = raw.trim()
    if (!value || !meta) return
    const problem = current.check?.(value)
    if (problem) { setError(problem); return }
    const next = { ...answers, [current.key]: value }
    if (current.key === 'title') setAutoTitle(false)
    if (current.key === 'problem' && (autoTitle || !next.title)) {
      next.title = suggestTitle(value) ?? ''
      setAutoTitle(!!next.title)
    }
    setAnswers(next)
    setDraft('')
    setError('')
    const titleStep = steps.findIndex((s) => s.key === 'title')
    let target = reviewing ? steps.length : step + 1
    if (!next.title && step < titleStep && target >= titleStep) target = titleStep
    else if (next.title && target === titleStep) target++
    if (target === steps.length) {
      if (!reviewing || current.key === 'problem' || current.key === 'title') {
        const guess = guessCategory(next.title, meta.categories) ?? guessCategory(next.problem, meta.categories)
        chooseCategory(guess ? String(guess.id) : NO_CATEGORY)
      }
      setReviewing(true)
    }
    setStep(target)
  }

  function edit(index: number) {
    setDraft(steps[index].fixed ? '' : answers[steps[index].key])
    setError('')
    setStep(index)
  }

  function chooseCategory(id: string) {
    if (id === category) return
    setCategory(id)
    setSubject(NO_SUBJECT)
  }

  async function submit() {
    setSending(true)
    try {
      const { id } = await api<{ id: number }>('/api/tickets', 'POST', { ...answers, anydesk, categoryId: category === NO_CATEGORY ? null : Number(category), subjectId: subject === NO_SUBJECT ? null : Number(subject) })
      const failed = files.length ? await uploadFiles(id, files) : []
      if (failed.length) toast.warning(`Chamado #${id} aberto, mas estes arquivos não foram enviados: ${failed.join(', ')}`, { duration: 10000 })
      else toast.success(`Chamado #${id} aberto`)
      router.push(`/chamados/${id}`)
    } catch (e: any) {
      toast.error(e.message)
      setSending(false)
    }
  }

  const subjects = meta?.categories.find((c) => String(c.id) === category)?.subjects ?? []
  const visible = reviewing ? steps.length : step
  return (
    <div>
      <Topbar />
      <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-[720px] flex-col p-6">
        <div className="mb-5 flex items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight">Abrir chamado</h1>
          <Button asChild variant="ghost" size="sm"><Link href="/chamados">Cancelar</Link></Button>
        </div>

        {loadError && <Alert variant="destructive"><AlertDescription>{loadError}</AlertDescription></Alert>}
        {!meta && !loadError && <p className="text-sm text-muted-foreground">Preparando a conversa…</p>}

        {meta && <>
          <div className="flex-1 space-y-4" aria-live="polite">
            <Bot>
              <p>Olá, {meta.name.split(' ')[0]}! Vou abrir o chamado com você.</p>
              {meta.sector && <p className="mt-1">Setor: <strong className="font-semibold">{meta.sector}</strong></p>}
              {meta.email && (
                <p className="mt-1 break-words">
                  As respostas vão para <strong className="font-semibold">{meta.email}</strong>.{' '}
                  <button type="button" className="underline underline-offset-2" disabled={sending} onClick={() => setEditingEmail(true)}>Trocar e-mail</button>
                </p>
              )}
            </Bot>
            {steps.slice(0, visible).map((s, i) => (s.key === 'title' && (autoTitle || !answers.title) ? null : (
              <div key={s.key} className="space-y-3">
                <Bot>{s.ask}</Bot>
                <div className="flex items-center justify-end gap-1">
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" disabled={sending} aria-label={`Corrigir: ${answers[s.key].slice(0, 40)}`} onClick={() => edit(i)}><Pencil className="h-3.5 w-3.5" /></Button>
                  <p className="max-w-[80%] whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-neutral-200 px-4 py-2.5 text-sm leading-relaxed text-neutral-900 dark:bg-neutral-300">{answers[s.key]}</p>
                </div>
              </div>
            )))}
            {!done && <Bot>{reviewing ? `Vamos corrigir. ${current.ask}` : current.ask}</Bot>}
            {done && (
              <Bot>
                <p>Pronto! Com base no seu relato, a equipe vai receber o chamado assim, junto com o texto completo:</p>
                <div className="my-2 break-words border-l-2 border-primary pl-3">
                  <p>
                    <span className="text-muted-foreground">Assunto:</span> <strong className="font-semibold">{answers.title}</strong>{' '}
                    <button type="button" className="underline underline-offset-2" disabled={sending} onClick={() => edit(steps.findIndex((s) => s.key === 'title'))}>Trocar assunto</button>
                  </p>
                  <p className="mt-1"><span className="text-muted-foreground">Resumo:</span> {summarize(answers.problem)}</p>
                </div>
                <p>Se estiver certo, envie. Para mudar uma resposta, use o lápis ao lado dela.</p>
              </Bot>
            )}
          </div>

          {!done && (
            <div className="sticky bottom-0 mt-5 space-y-3 border-t bg-background pb-2 pt-4">
              {current.options && (
                <div className="flex flex-wrap gap-2">
                  {current.options(meta).map((o) => <Button key={o} type="button" variant="outline" size="sm" className="rounded-full" onClick={() => answer(o)}>{o}</Button>)}
                </div>
              )}
              {!current.fixed && (
                <form noValidate className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); answer(draft) }}>
                  {current.long ? (
                    <Textarea
                      ref={field} value={draft} rows={4} aria-label="Sua resposta" placeholder={current.placeholder}
                      onChange={(e) => { setDraft(e.target.value); setError('') }}
                      onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); answer(draft) } }}
                    />
                  ) : (
                    <Input ref={field} value={draft} type={current.key === 'email' ? 'email' : 'text'} aria-label="Sua resposta" placeholder={current.placeholder} onChange={(e) => { setDraft(e.target.value); setError('') }} />
                  )}
                  <Button type="submit" size="icon" aria-label="Enviar resposta" disabled={!draft.trim()}><SendHorizontal className="h-4 w-4" /></Button>
                </form>
              )}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {reviewing && answers.title && <Button variant="link" size="sm" className="px-0" onClick={() => { setDraft(''); setError(''); setStep(steps.length) }}>Manter como estava</Button>}
            </div>
          )}

          {done && (
            <div className="mt-5 space-y-4 rounded-xl border bg-card p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="t-category">Categoria</Label>
                  <Select value={category} onValueChange={chooseCategory} disabled={sending}>
                    <SelectTrigger id="t-category"><SelectValue /></SelectTrigger>
                    <SelectContent className="max-h-72">
                      <SelectItem value={NO_CATEGORY}>Não sei dizer</SelectItem>
                      {meta.categories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                {subjects.length > 0 && (
                  <div className="space-y-1.5">
                    <Label htmlFor="t-subject">Assunto</Label>
                    <Select value={subject} onValueChange={setSubject} disabled={sending}>
                      <SelectTrigger id="t-subject"><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-72">
                        <SelectItem value={NO_SUBJECT}>Outro assunto</SelectItem>
                        {subjects.map((s) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="t-anydesk">Anydesk (opcional)</Label>
                  <Input id="t-anydesk" value={anydesk} maxLength={LIMITS.anydesk} disabled={sending} onChange={(e) => setAnydesk(e.target.value)} placeholder="Para acesso remoto" aria-describedby="t-anydesk-help" />
                  <p id="t-anydesk-help" className="text-xs text-muted-foreground">{meta.anydesk ? 'Trocou de máquina? Atualize aqui.' : 'Fica salvo para os próximos chamados.'}</p>
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Fotos e arquivos (opcional)</p>
                <p className="text-xs text-muted-foreground">Uma foto da tela com o erro ajuda muito.</p>
                <FilePicker files={files} onChange={setFiles} disabled={sending} />
              </div>
              <Button size="lg" className="w-full" onClick={() => (files.length ? submit() : setConfirmNoFile(true))} disabled={sending}>
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{sending ? 'Enviando…' : 'Enviar chamado'}
              </Button>
            </div>
          )}
          <div ref={end} />
          <AlertDialog open={confirmNoFile} onOpenChange={setConfirmNoFile}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Enviar sem nenhum anexo?</AlertDialogTitle>
                <AlertDialogDescription>Você não anexou foto nem arquivo. Uma foto da tela com o erro ajuda a equipe a resolver mais rápido.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar e anexar</AlertDialogCancel>
                <AlertDialogAction onClick={submit}>Enviar sem anexo</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {editingEmail && <EmailDialog email={meta.email} onClose={() => setEditingEmail(false)} onSaved={(email) => setMeta({ ...meta, email })} />}
        </>}
      </div>
    </div>
  )
}
