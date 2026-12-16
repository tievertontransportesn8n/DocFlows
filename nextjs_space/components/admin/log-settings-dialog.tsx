'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { RETENTION_OPTIONS, SESSION_TIMEOUT_OPTIONS, retentionLabel, type LogSettingsValues } from '@/lib/audit-catalog'

export function LogSettingsDialog({ open, onOpenChange, onSaved }: {
  open: boolean
  onOpenChange: (v: boolean) => void
  onSaved: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Configurações dos logs</DialogTitle>
          <DialogDescription>Valem para todos os usuários do sistema.</DialogDescription>
        </DialogHeader>
        <SettingsForm onClose={() => onOpenChange(false)} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  )
}

function SettingsForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [saved, setSaved] = useState<LogSettingsValues | null>(null)
  const [form, setForm] = useState<LogSettingsValues | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetch('/api/admin/logs/settings', { cache: 'no-store' })
      .then(async (r) => { if (!r.ok) throw new Error(); return r.json() })
      .then((d) => { setSaved(d); setForm(d) })
      .catch(() => setError('Não foi possível carregar as configurações.'))
  }, [])

  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>
  if (!form || !saved) {
    return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando…</p>
  }

  const set = (patch: Partial<LogSettingsValues>) => setForm({ ...form, ...patch })
  const days = (v: number) => v || Infinity
  const shortens = days(form.retentionDays) < days(saved.retentionDays)

  async function save() {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/logs/settings', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error)
      toast.success('Configurações salvas')
      onSaved()
      onClose()
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível salvar.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="log-retention">Guardar os logs por</Label>
          <Select value={String(form.retentionDays)} onValueChange={(v) => set({ retentionDays: Number(v) })}>
            <SelectTrigger id="log-retention"><SelectValue /></SelectTrigger>
            <SelectContent>
              {RETENTION_OPTIONS.map((o) => <SelectItem key={o.value} value={String(o.value)}>{o.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {shortens ? (
            <p role="alert" className="text-xs text-destructive">
              Ao salvar, os registros com mais de {retentionLabel(form.retentionDays)} serão apagados definitivamente.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              {form.retentionDays ? 'Registros mais antigos são apagados automaticamente.' : 'Nenhum registro será apagado.'}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="log-timeout">Encerrar sessão sem sinal após</Label>
          <Select value={String(form.sessionTimeoutMinutes)} onValueChange={(v) => set({ sessionTimeoutMinutes: Number(v) })}>
            <SelectTrigger id="log-timeout"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SESSION_TIMEOUT_OPTIONS.map((m) => <SelectItem key={m} value={String(m)}>{m} minutos</SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">Afeta só a contagem do tempo de sessão. O usuário continua conectado.</p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="log-kanban">Registrar ações do Kanban</Label>
            <Switch id="log-kanban" checked={form.recordKanban} onCheckedChange={(recordKanban) => set({ recordKanban })} />
          </div>
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="log-reminders">Registrar ações dos Lembretes</Label>
            <Switch id="log-reminders" checked={form.recordReminders} onCheckedChange={(recordReminders) => set({ recordReminders })} />
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancelar</Button>
        <Button onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</Button>
      </DialogFooter>
    </>
  )
}
