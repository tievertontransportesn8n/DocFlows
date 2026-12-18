'use client'

import { useEffect, useMemo, useState } from 'react'
import { Banknote, Save, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Topbar } from '@/components/layout/topbar'
import { api } from '@/components/payments/payment-ui'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { plain } from '@/lib/tickets'

type User = { id: number; name: string; username: string | null; jobTitle: string | null; sectorName: string | null }
type Data = { users: User[]; agentIds: number[] }

const isFinance = (u: User) => plain(u.sectorName).includes('financ')

export function PaymentAgentsManagement() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [search, setSearch] = useState('')
  const [allSectors, setAllSectors] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api<Data>('/api/admin/payments/agents')
      .then((d) => { setData(d); setSelected(d.agentIds) })
      .catch((e) => setError(e.message))
  }, [])

  const users = useMemo(() => {
    const q = plain(search)
    return (data?.users ?? []).filter((u) =>
      (allSectors || isFinance(u) || selected.includes(u.id)) &&
      (!q || plain(`${u.name} ${u.username ?? ''} ${u.sectorName ?? ''}`).includes(q)))
  }, [data, search, allSectors, selected])

  const changed = !!data && (selected.length !== data.agentIds.length || selected.some((id) => !data.agentIds.includes(id)))

  async function save() {
    setSaving(true)
    try {
      const result = await api<{ agentIds: number[] }>('/api/admin/payments/agents', 'PUT', { userIds: selected })
      setData((d) => (d ? { ...d, agentIds: result.agentIds } : d))
      setSelected(result.agentIds)
      toast.success('Atendentes salvos')
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[900px] space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><Banknote className="h-6 w-6 text-primary" /> Atendentes de pagamentos</h1>
            <p className="mt-1 text-sm text-muted-foreground">Quem estiver marcado vê todos os pedidos de pagamento e muda a situação deles. Os demais só abrem e acompanham os próprios pedidos.</p>
          </div>
          <Button onClick={save} disabled={!changed || saving} loading={saving}><Save className="mr-2 h-4 w-4" /> Salvar</Button>
        </div>

        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}

        <div className="flex flex-wrap items-center gap-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar usuários" placeholder="Buscar por nome, usuário ou setor…" className="pl-10" />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="pa-all" checked={allSectors} onCheckedChange={setAllSectors} />
            <Label htmlFor="pa-all">Mostrar todos os setores</Label>
          </div>
        </div>

        <p className="text-sm text-muted-foreground">{selected.length} atendente(s) selecionado(s){!allSectors && ' · mostrando o setor Financeiro e quem já está marcado'}</p>

        <div className="overflow-hidden rounded-xl border bg-card">
          {!data && !error && Array.from({ length: 4 }, (_, i) => <div key={i} className="border-b p-4 last:border-0"><Skeleton className="h-5 w-1/2" /></div>)}
          {data && users.length === 0 && (
            <p className="p-8 text-center text-sm text-muted-foreground">
              {allSectors || search ? 'Nenhum usuário encontrado.' : 'Nenhum usuário do setor Financeiro. Ligue "Mostrar todos os setores" para escolher de outro setor.'}
            </p>
          )}
          {users.map((u) => {
            const on = selected.includes(u.id)
            return (
              <label key={u.id} htmlFor={`pa-${u.id}`} className="flex cursor-pointer items-center gap-3 border-b px-4 py-3 last:border-0 hover:bg-muted/60">
                <Checkbox id={`pa-${u.id}`} checked={on} onCheckedChange={(v) => setSelected((s) => (v === true ? [...s, u.id] : s.filter((x) => x !== u.id)))} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{u.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{[u.username, u.jobTitle, u.sectorName ?? 'Sem setor'].filter(Boolean).join(' · ')}</span>
                </span>
              </label>
            )
          })}
        </div>
      </div>
    </div>
  )
}
