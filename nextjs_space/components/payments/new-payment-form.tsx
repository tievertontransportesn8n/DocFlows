'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Banknote, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { api, FileField, Segmented } from '@/components/payments/payment-ui'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import {
  detectPixKey, formatAmount, isFullName, parseAmount, PAYMENT_LIMITS, PAYMENT_MAX_FILES, PAYMENT_METHODS, pixKeyTypeLabel,
} from '@/lib/payments'

type Form = {
  method: string; pixKey: string; payee: string; amount: string; notes: string
  hasInvoice: string; authorizedBy: string; boleto: File[]; notas: File[]
}
const EMPTY: Form = { method: '', pixKey: '', payee: '', amount: '', notes: '', hasInvoice: '', authorizedBy: '', boleto: [], notas: [] }

/** Mesmas regras do servidor; a primeira mensagem de cada campo aparece abaixo dele. */
function validate(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {}
  if (!f.method) e.method = 'Escolha PIX ou boleto.'
  if (f.method === 'PIX') {
    const detected = detectPixKey(f.pixKey)
    if ('error' in detected) e.pixKey = detected.error
  }
  if (f.payee.trim().length < 3) e.payee = 'Informe o nome de quem vai receber.'
  if (f.method === 'BOLETO' && f.boleto.length === 0) e.boleto = 'Anexe o boleto.'
  const amount = parseAmount(f.amount)
  if (amount === null || amount <= 0 || amount > PAYMENT_LIMITS.maxAmount) e.amount = 'Informe um valor válido, por exemplo 1.250,00.'
  if (f.notes.trim().length < 5) e.notes = 'Conte para onde vai o pagamento e para que será usado.'
  if (!f.hasInvoice) e.hasInvoice = 'Informe se tem nota fiscal.'
  if (!isFullName(f.authorizedBy)) e.authorizedBy = 'Informe nome e sobrenome de quem autorizou.'
  return e
}

export function NewPaymentForm() {
  const router = useRouter()
  const [form, setForm] = useState<Form>(EMPTY)
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }))

  const errors = tried ? validate(form) : {}
  // Mostra o tipo assim que a chave é reconhecida; o erro só aparece depois de tentar enviar.
  const detected = form.pixKey.trim() ? detectPixKey(form.pixKey) : null
  const detectedType = detected && 'type' in detected ? pixKeyTypeLabel(detected.type) : null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTried(true)
    const found = validate(form)
    if (Object.keys(found).length) {
      toast.error('Confira os campos destacados.')
      document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"] button')?.focus()
      return
    }
    const data = new FormData()
    for (const key of ['method', 'pixKey', 'payee', 'amount', 'notes', 'hasInvoice', 'authorizedBy'] as const) data.set(key, form[key])
    if (form.method === 'BOLETO') form.boleto.forEach((f) => data.append('boleto', f))
    form.notas.forEach((f) => data.append('nota', f))
    setSending(true)
    setError('')
    try {
      const { id } = await api<{ id: number }>('/api/payments', 'POST', data)
      toast.success(`Pedido #${id} enviado para o financeiro`)
      router.push(`/pagamentos/${id}`)
    } catch (err: any) {
      setError(err.message)
      setSending(false)
    }
  }

  const maxNotas = PAYMENT_MAX_FILES - (form.method === 'BOLETO' ? form.boleto.length : 0)

  return (
    <div>
      <Topbar />
      <form onSubmit={submit} noValidate className="mx-auto max-w-[760px] space-y-6 p-6">
        <div>
          <Link href="/pagamentos" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Pagamentos</Link>
          <h1 className="mt-2 flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><Banknote className="h-6 w-6 text-primary" /> Novo pedido de pagamento</h1>
          <p className="mt-1 text-sm text-muted-foreground">O pedido vai para a equipe de pagamentos do financeiro. Você acompanha a situação por aqui.</p>
        </div>

        <section className="space-y-5 rounded-xl border bg-card p-5">
          <Field label="Forma de pagamento" error={errors.method}>
            <Segmented label="Forma de pagamento" value={form.method} invalid={!!errors.method} disabled={sending}
              options={PAYMENT_METHODS.map((m) => [m.value, m.label])} onChange={(method) => set({ method })} />
          </Field>

          {form.method === 'PIX' && (
            <Field label="Chave PIX" hint="CPF, CNPJ, e-mail, telefone ou chave aleatória. O tipo é identificado automaticamente." htmlFor="p-key" error={errors.pixKey}>
              <Input id="p-key" value={form.pixKey} disabled={sending} aria-invalid={!!errors.pixKey} aria-describedby="p-key-type" autoComplete="off"
                maxLength={120} onChange={(e) => set({ pixKey: e.target.value })} />
              <p id="p-key-type" aria-live="polite" className="text-xs text-muted-foreground">
                {detectedType
                  ? <span className="font-medium text-emerald-700 dark:text-emerald-400">Chave identificada: {detectedType}</span>
                  : form.pixKey.trim() && !errors.pixKey ? 'Continue digitando a chave…' : null}
                {detectedType === 'CPF' && ' · Se for um celular, digite com o DDD entre parênteses, por exemplo (47) 99988-7766.'}
              </p>
            </Field>
          )}

          {form.method === 'BOLETO' && (
            <Field label="Boleto" hint="PDF ou imagem do boleto." htmlFor="p-boleto" error={errors.boleto}>
              <FileField id="p-boleto" files={form.boleto} max={1} disabled={sending} invalid={!!errors.boleto} onChange={(boleto) => set({ boleto })} />
            </Field>
          )}

          {form.method && (
            <>
              <Field label="Favorecido" hint={form.method === 'BOLETO' ? 'Nome de quem vai receber: quem emitiu o boleto.' : 'Nome de quem vai receber.'} htmlFor="p-payee" error={errors.payee}>
                <Input id="p-payee" value={form.payee} disabled={sending} aria-invalid={!!errors.payee} maxLength={PAYMENT_LIMITS.payee} onChange={(e) => set({ payee: e.target.value })} />
              </Field>
              <Field label="Valor (R$)" htmlFor="p-amount" error={errors.amount}>
                <Input id="p-amount" value={form.amount} disabled={sending} aria-invalid={!!errors.amount} inputMode="decimal" placeholder="0,00" className="max-w-[220px]"
                  onChange={(e) => set({ amount: e.target.value })}
                  onBlur={() => { const v = parseAmount(form.amount); if (v !== null && v > 0) set({ amount: formatAmount(v).replace(/^R\$\s?/, '') }) }} />
              </Field>
              <Field label="Observação" hint="Para onde vai este pagamento e para que será usado." htmlFor="p-notes" error={errors.notes}>
                <Textarea id="p-notes" rows={4} value={form.notes} disabled={sending} aria-invalid={!!errors.notes} maxLength={PAYMENT_LIMITS.notes} onChange={(e) => set({ notes: e.target.value })} />
              </Field>
            </>
          )}
        </section>

        {form.method && (
          <section className="space-y-5 rounded-xl border bg-card p-5">
            <Field label="Tem nota fiscal?" error={errors.hasInvoice}>
              <div data-invalid={!!errors.hasInvoice}>
                <Segmented label="Tem nota fiscal?" value={form.hasInvoice} invalid={!!errors.hasInvoice} disabled={sending}
                  options={[['sim', 'Sim, tem nota'], ['nao', 'Não tem nota']]} onChange={(hasInvoice) => set({ hasInvoice, ...(hasInvoice === 'nao' ? { notas: [] } : {}) })} />
              </div>
            </Field>
            {form.hasInvoice === 'sim' && (
              <Field label="Nota fiscal (opcional)" hint="Se já tiver o arquivo, anexe aqui. Dá para enviar depois também." htmlFor="p-nota">
                <FileField id="p-nota" files={form.notas} max={Math.max(0, maxNotas)} disabled={sending} onChange={(notas) => set({ notas })} />
              </Field>
            )}
            <Field label="Autorizado por" hint="Nome completo de quem autorizou o pagamento." htmlFor="p-auth" error={errors.authorizedBy}>
              <Input id="p-auth" value={form.authorizedBy} disabled={sending} aria-invalid={!!errors.authorizedBy} maxLength={PAYMENT_LIMITS.authorizedBy} autoComplete="off" onChange={(e) => set({ authorizedBy: e.target.value })} />
            </Field>
          </section>
        )}

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        <div className="flex justify-end gap-2">
          <Button asChild variant="ghost"><Link href="/pagamentos">Cancelar</Link></Button>
          <Button type="submit" size="lg" disabled={sending || !form.method} loading={sending}><Send className="mr-2 h-4 w-4" /> Enviar pedido</Button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, hint, htmlFor, error, children }: { label: string; hint?: string; htmlFor?: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      {htmlFor ? <Label htmlFor={htmlFor}>{label}</Label> : <p className="text-sm font-medium">{label}</p>}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {children}
      {error && <p className={cn('text-xs text-destructive')} role="alert">{error}</p>}
    </div>
  )
}
