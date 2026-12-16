'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronDown, LifeBuoy, Pencil, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { api } from '@/components/tickets/ticket-ui'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { plain } from '@/lib/tickets'
import { cn } from '@/lib/utils'

type Subject = { id: number; name: string; isActive: boolean }
type Category = { id: number; name: string; internal: boolean; isActive: boolean; tickets: number; subjects: Subject[] }
type Run = (kind: 'categories' | 'subjects', method: 'POST' | 'PATCH', body: unknown) => Promise<boolean>

/** Opções que aparecem para o usuário ao abrir um chamado. */
export function TicketsAdmin() {
  const [list, setList] = useState<Category[] | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => api<Category[]>('/api/admin/tickets/categories').then((d) => { setList(d); setError('') }).catch((e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])

  const run: Run = async (kind, method, body) => {
    setBusy(true)
    try {
      await api(`/api/admin/tickets/${kind}`, method, body)
      await load()
      return true
    } catch (e: any) {
      toast.error(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const term = plain(search)
  const shown = (list ?? []).filter((c) => !term || [c.name, ...c.subjects.map((s) => s.name)].some((n) => plain(n).includes(term)))
  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[900px] space-y-6 p-6">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><LifeBuoy className="h-6 w-6 text-primary" /> Configurar chamados</h1>
          <p className="mt-1 text-sm text-muted-foreground">Categorias e assuntos que o usuário pode escolher ao abrir um chamado.</p>
        </div>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <AddForm label="Nova categoria" busy={busy} onAdd={(name) => run('categories', 'POST', { name })} />
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar…" aria-label="Buscar categoria ou assunto" className="pl-10" />
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          {!list && !error && <p className="p-8 text-center text-sm text-muted-foreground">Carregando…</p>}
          {list && shown.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">Nenhuma categoria encontrada.</p>}
          {shown.map((c) => {
            const active = c.subjects.filter((s) => s.isActive).length
            const expanded = open === c.id
            return (
              <div key={c.id} className="border-b last:border-0">
                <button type="button" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : c.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60">
                  <span className={cn('min-w-0 flex-1 truncate text-sm font-medium', !c.isActive && 'text-muted-foreground')}>{c.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {[!c.isActive ? 'indisponível' : c.internal && 'só administradores', active === 0 ? 'sem assuntos' : active === 1 ? '1 assunto' : `${active} assuntos`].filter(Boolean).join(' · ')}
                  </span>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')} />
                </button>
                {expanded && <CategoryPanel category={c} busy={busy} run={run} />}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function CategoryPanel({ category: c, busy, run }: { category: Category; busy: boolean; run: Run }) {
  return (
    <div className="space-y-5 border-t bg-muted/30 p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <NameField name={c.name} busy={busy} onSave={(name) => run('categories', 'PATCH', { id: c.id, name })} />
        <div className="flex items-center gap-2">
          <Switch id={`c-active-${c.id}`} checked={c.isActive} disabled={busy} onCheckedChange={(isActive) => run('categories', 'PATCH', { id: c.id, isActive })} />
          <Label htmlFor={`c-active-${c.id}`} className="font-normal">Disponível</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id={`c-internal-${c.id}`} checked={c.internal} disabled={busy} onCheckedChange={(internal) => run('categories', 'PATCH', { id: c.id, internal })} />
          <Label htmlFor={`c-internal-${c.id}`} className="font-normal">Só administradores</Label>
        </div>
        <span className="text-xs text-muted-foreground sm:ml-auto">{c.tickets.toLocaleString('pt-BR')} chamado(s)</span>
      </div>
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Assuntos</h2>
        {c.subjects.length === 0
          ? <p className="text-sm text-muted-foreground">Nenhum assunto. Sem assuntos, o usuário escolhe só a categoria.</p>
          : (
            <ul className="divide-y rounded-lg border bg-card">
              {c.subjects.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <NameField name={s.name} muted={!s.isActive} busy={busy} onSave={(name) => run('subjects', 'PATCH', { id: s.id, name })} />
                  <Switch aria-label={`${s.name}: disponível`} checked={s.isActive} disabled={busy} onCheckedChange={(isActive) => run('subjects', 'PATCH', { id: s.id, isActive })} />
                </li>
              ))}
            </ul>
          )}
        <AddForm label="Novo assunto" busy={busy} onAdd={(name) => run('subjects', 'POST', { categoryId: c.id, name })} />
      </div>
    </div>
  )
}

function AddForm({ label, busy, onAdd }: { label: string; busy: boolean; onAdd: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState('')
  return (
    <form className="flex w-full gap-2 sm:w-auto" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && await onAdd(name)) setName('') }}>
      <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={label} aria-label={label} className="sm:w-72" />
      <Button type="submit" disabled={busy || !name.trim()}>Adicionar</Button>
    </form>
  )
}

/** Nome com edição no próprio lugar. */
function NameField({ name, muted, busy, onSave }: { name: string; muted?: boolean; busy: boolean; onSave: (name: string) => Promise<boolean> }) {
  const [value, setValue] = useState<string | null>(null)
  if (value === null) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <span className={cn('truncate text-sm', muted && 'text-muted-foreground')}>{name}</span>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Renomear ${name}`} disabled={busy} onClick={() => setValue(name)}><Pencil className="h-3.5 w-3.5" /></Button>
      </div>
    )
  }
  return (
    <form className="flex min-w-0 flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (value.trim() === name || await onSave(value)) setValue(null) }}>
      <Input autoFocus value={value} maxLength={120} aria-label={`Novo nome de ${name}`} onChange={(e) => setValue(e.target.value)} className="h-8 w-56" />
      <Button size="sm" type="submit" disabled={busy || !value.trim()}>Salvar</Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => setValue(null)}>Cancelar</Button>
    </form>
  )
}
