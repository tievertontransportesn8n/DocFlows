'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { Loader2, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { api } from '@/components/tickets/ticket-ui'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { COMPANY_EMAIL_DOMAIN, companyEmailName, EMAIL_LATER_COOKIE, toCompanyEmail } from '@/lib/company-email'

/** Pede só o começo do e-mail: o domínio da empresa é fixo. */
function EmailForm({ initial, submitLabel, onSaved }: { initial: string | null; submitLabel: string; onSaved: (email: string) => void }) {
  const [name, setName] = useState(companyEmailName(initial))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const email = toCompanyEmail(name)
    if (!email) {
      setError(name.includes('@') ? `Use o e-mail da empresa, que termina em @${COMPANY_EMAIL_DOMAIN}.` : 'Confira o e-mail: use só letras, números, ponto, hífen ou sublinhado.')
      return
    }
    setSaving(true)
    try {
      const saved = await api<{ email: string }>('/api/profile/email', 'PUT', { email })
      toast.success('E-mail salvo')
      onSaved(saved.email)
    } catch (err: any) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <form noValidate onSubmit={save} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="company-email">Seu e-mail da empresa</Label>
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
          <Input
            id="company-email" value={name} autoFocus autoCapitalize="none" autoComplete="off" spellCheck={false} disabled={saving}
            placeholder="nome.sobrenome" aria-describedby="company-email-domain" aria-invalid={!!error}
            onChange={(e) => { setName(e.target.value); setError('') }}
          />
          <span id="company-email-domain" className="shrink-0 text-sm text-muted-foreground">@{COMPANY_EMAIL_DOMAIN}</span>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      <Button type="submit" className="w-full" disabled={saving || !name.trim()}>
        {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{submitLabel}
      </Button>
    </form>
  )
}

/** Primeiro acesso: aparece no lugar das telas até a pessoa informar o e-mail ou deixar para depois. */
export function EmailSetup({ name, loginKey }: { name: string; loginKey: string }) {
  const router = useRouter()
  function later() {
    document.cookie = `${EMAIL_LATER_COOKIE}=${encodeURIComponent(loginKey)}; path=/; samesite=lax`
    router.refresh()
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-5 rounded-xl border bg-card p-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground"><Mail className="h-5 w-5" /></span>
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-bold tracking-tight">Olá, {name.split(' ')[0]}! Qual é o seu e-mail?</h1>
          <p className="text-sm text-muted-foreground">Vamos usá-lo para enviar as respostas dos seus chamados. Você só precisa informar uma vez.</p>
        </div>
        <EmailForm initial={null} submitLabel="Salvar e continuar" onSaved={() => router.refresh()} />
        <div className="flex justify-between">
          <Button variant="link" size="sm" className="px-0 text-muted-foreground" onClick={later}>Informar depois</Button>
          <Button variant="link" size="sm" className="px-0 text-muted-foreground" onClick={() => signOut({ redirectTo: '/login' })}>Sair</Button>
        </div>
      </div>
    </main>
  )
}

/** Troca do e-mail já cadastrado. Monte só quando for abrir. */
export function EmailDialog({ email, onClose, onSaved }: { email: string | null; onClose: () => void; onSaved?: (email: string) => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Meu e-mail</DialogTitle>
          <DialogDescription>Vale para os próximos chamados. Os já abertos continuam com o e-mail de antes.</DialogDescription>
        </DialogHeader>
        <EmailForm initial={email} submitLabel="Salvar" onSaved={(saved) => { onSaved?.(saved); onClose() }} />
      </DialogContent>
    </Dialog>
  )
}
