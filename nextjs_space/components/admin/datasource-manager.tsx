'use client'

import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DB_TYPES, isDbType, type DbType } from '@/lib/db-types'
import { Database, Plus, Trash2, Pencil, PlugZap, CheckCircle2, XCircle, Loader2 } from 'lucide-react'

type DataSource = {
  id: number
  name: string
  type: string
  host: string
  port: number
  database: string
  username: string
  ssl: boolean
  isActive: boolean
  lastTestedAt: string | null
  lastTestOk: boolean | null
  lastTestMsg: string | null
  authEnabled: boolean
  authSql: string | null
  _count?: { screens: number }
}

const emptyForm = { name: '', type: 'postgresql' as DbType, host: '', port: '5432', database: '', username: '', password: '', ssl: false, authEnabled: false, authSql: '' }

export function DataSourceManager() {
  const [items, setItems] = useState<DataSource[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<DataSource | null>(null)
  const [form, setForm] = useState({ ...emptyForm })
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/datasources')
      const data = await res.json()
      setItems(Array.isArray(data) ? data : [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  function openCreate() {
    setEditing(null)
    setForm({ ...emptyForm })
    setError('')
    setFeedback(null)
    setOpen(true)
  }

  function openEdit(ds: DataSource) {
    setEditing(ds)
    setForm({
      name: ds.name, type: isDbType(ds.type) ? ds.type : 'postgresql', host: ds.host, port: String(ds.port), database: ds.database,
      username: ds.username, password: '', ssl: ds.ssl,
      authEnabled: ds.authEnabled, authSql: ds.authSql ?? '',
    })
    setError('')
    setFeedback(null)
    setOpen(true)
  }

  /** Ajusta a porta junto com o tipo, se ela ainda for a padrão. */
  function changeType(type: DbType) {
    const isDefaultPort = Object.values(DB_TYPES).some((t) => String(t.port) === form.port)
    setForm({ ...form, type, port: isDefaultPort || !form.port ? String(DB_TYPES[type].port) : form.port })
  }

  async function save() {
    setSaving(true)
    setError('')
    try {
      const payload: any = { ...form, port: Number(form.port) || DB_TYPES[form.type].port }
      if (editing && !form.password) delete payload.password
      const res = await fetch(editing ? `/api/admin/datasources/${editing.id}` : '/api/admin/datasources', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'Não foi possível salvar.')
        return
      }
      setOpen(false)
      if (data.test) setFeedback({ ok: !!data.test.ok, message: data.test.message || 'Sem resposta.' })
      await load()
    } catch {
      setError('O servidor não respondeu corretamente. Tente novamente.')
    } finally {
      setSaving(false)
    }
  }

  async function test(id: number) {
    setTesting(id)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/datasources/${id}/test`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const data = await res.json()
      setFeedback({ ok: !!data.ok, message: data.message || 'Sem resposta.' })
      await load()
    } catch {
      setFeedback({ ok: false, message: 'Não foi possível testar: o servidor não respondeu corretamente.' })
    } finally {
      setTesting(null)
    }
  }

  async function remove(id: number) {
    if (!confirm('Remover esta conexão?')) return
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/datasources/${id}`, { method: 'DELETE' })
      const data = await res.json()
      setFeedback({ ok: res.ok, message: res.ok ? 'Conexão removida.' : data?.error || 'Não foi possível remover a conexão.' })
      await load()
    } catch {
      setFeedback({ ok: false, message: 'Não foi possível remover: o servidor não respondeu corretamente.' })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight">Conexão com o banco</h2>
          <p className="text-sm text-muted-foreground">Credenciais do seu banco existente. A senha é cifrada e nunca é exibida.</p>
        </div>
        <Button size="sm" onClick={openCreate}><Plus className="mr-1.5 h-4 w-4" />Nova conexão</Button>
      </div>

      {feedback && (
        <div className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${feedback.ok ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-destructive/30 bg-destructive/10 text-destructive'}`}>
          {feedback.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="break-all">{feedback.message}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</div>
      ) : items.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
            <Database className="h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium">Nenhuma conexão cadastrada</p>
            <p className="max-w-sm text-sm text-muted-foreground">Cadastre host, porta, database, usuário e senha do seu banco para começar a mapear telas.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {items.map((ds) => (
            <Card key={ds.id}>
              <CardContent className="flex flex-wrap items-center gap-3 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-muted"><Database className="h-4 w-4" /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">{ds.name}</p>
                    {ds.lastTestOk === true && <Badge variant="secondary" className="text-[10px]">conectado</Badge>}
                    {ds.lastTestOk === false && <Badge variant="destructive" className="text-[10px]">falha</Badge>}
                    {!ds.isActive && <Badge variant="outline" className="text-[10px]">inativa</Badge>}
                    {ds.authEnabled && <Badge variant="outline" className="text-[10px]">login externo</Badge>}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{isDbType(ds.type) ? DB_TYPES[ds.type].label : ds.type} · {ds.username}@{ds.host}:{ds.port}/{ds.database} · {ds._count?.screens ?? 0} tela(s)</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="outline" size="sm" onClick={() => test(ds.id)} disabled={testing === ds.id}>
                    {testing === ds.id ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <PlugZap className="mr-1.5 h-3.5 w-3.5" />}
                    Testar
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(ds)} aria-label="Editar"><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => remove(ds.id)} aria-label="Remover"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar conexão' : 'Nova conexão'}</DialogTitle>
            <DialogDescription>As credenciais são cifradas com AES-256-GCM antes de serem gravadas.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ds-type">Tipo de banco</Label>
              <Select value={form.type} onValueChange={(v) => changeType(v as DbType)}>
                <SelectTrigger id="ds-type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DB_TYPES).map(([value, t]) => <SelectItem key={value} value={value}>{t.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ds-name">Nome</Label>
              <Input id="ds-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Banco Logística" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ds-host">Host</Label>
              <Input id="ds-host" value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} placeholder="10.0.0.15" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ds-port">Porta</Label>
              <Input id="ds-port" value={form.port} onChange={(e) => setForm({ ...form, port: e.target.value })} placeholder={String(DB_TYPES[form.type].port)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ds-db">Database</Label>
              <Input id="ds-db" value={form.database} onChange={(e) => setForm({ ...form, database: e.target.value })} placeholder="producao" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ds-user">Usuário</Label>
              <Input id="ds-user" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="leitor" />
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="ds-pass">Senha {editing && <span className="text-xs text-muted-foreground">(deixe vazio para manter)</span>}</Label>
              <Input id="ds-pass" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" autoComplete="new-password" />
            </div>
            <div className="sm:col-span-2 flex items-center justify-between rounded-md border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Usar SSL</p>
                <p className="text-xs text-muted-foreground">Ative se o servidor exigir conexão segura.</p>
              </div>
              <Switch checked={form.ssl} onCheckedChange={(v) => setForm({ ...form, ssl: v })} />
            </div>
            <div className="sm:col-span-2 flex items-center justify-between rounded-md border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Login por esta tabela de usuários</p>
                <p className="text-xs text-muted-foreground">Valida usuário e senha (MD5 ou bcrypt) direto no banco externo.</p>
              </div>
              <Switch checked={form.authEnabled} onCheckedChange={(v) => setForm({ ...form, authEnabled: v })} />
            </div>
            {form.authEnabled && (
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="ds-authsql">SQL de autenticação</Label>
                <Textarea
                  id="ds-authsql"
                  rows={3}
                  className="font-mono text-xs"
                  value={form.authSql}
                  onChange={(e) => setForm({ ...form, authSql: e.target.value })}
                  placeholder="select u.nomecomplusa as nome, u.nomeusa as usuario, u.senhausa as senha from appusu u where u.ativousa = 'S' and lower(u.nomeusa) = lower($1)"
                />
                <p className="text-xs text-muted-foreground">
                  Recebe o login em <code className="rounded bg-muted px-1">$1</code>. Colunas aceitas: <code className="rounded bg-muted px-1">password_hash</code> ou <code className="rounded bg-muted px-1">senha</code>,
                  {' '}<code className="rounded bg-muted px-1">username</code>, <code className="rounded bg-muted px-1">name</code> e <code className="rounded bg-muted px-1">role</code> (ADMIN).
                </p>
              </div>
            )}
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar e testar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
