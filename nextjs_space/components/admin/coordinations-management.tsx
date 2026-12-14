'use client'

import { useState, useEffect, useCallback } from 'react'
import { Topbar } from '@/components/layout/topbar'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { FadeIn } from '@/components/ui/animate'
import { GitBranch, Plus } from 'lucide-react'
import { toast } from 'sonner'

export function CoordinationsManagement() {
  const [coords, setCoords] = useState<any[]>([])
  const [sectors, setSectors] = useState<any[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState({ name: '', sectorId: '', description: '' })

  const load = useCallback(() => {
    fetch('/api/coordinations').then(r => r.json()).then(d => setCoords(d ?? [])).catch(() => {})
    fetch('/api/sectors').then(r => r.json()).then(d => setSectors(d ?? [])).catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])

  async function handleSave() {
    if (!form.name || !form.sectorId) { toast.error('Nome e setor obrigatórios'); return }
    await fetch('/api/coordinations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, sectorId: Number(form.sectorId) }) })
    toast.success('Coordenação criada')
    setDialogOpen(false)
    setForm({ name: '', sectorId: '', description: '' })
    load()
  }

  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2"><GitBranch className="h-6 w-6 text-primary" /> Coordenações</h1>
              <p className="text-muted-foreground text-sm">{coords?.length ?? 0} coordenações cadastradas</p>
            </div>
            <Button onClick={() => { setForm({ name: '', sectorId: '', description: '' }); setDialogOpen(true) }}><Plus className="mr-2 h-4 w-4" /> Nova Coordenação</Button>
          </div>
        </FadeIn>
        <FadeIn>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Setor</TableHead>
                    <TableHead>Usuários</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(coords ?? []).map((c: any) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell><Badge variant="secondary">{c.sector?.name ?? '—'}</Badge></TableCell>
                      <TableCell>{c._count?.users ?? 0}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </FadeIn>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Nova Coordenação</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Nome</Label><Input value={form.name} onChange={(e: any) => setForm({ ...form, name: e.target.value })} /></div>
              <div>
                <Label>Setor</Label>
                <Select value={form.sectorId} onValueChange={(v: string) => setForm({ ...form, sectorId: v })}>
                  <SelectTrigger><SelectValue placeholder="Selecione o setor" /></SelectTrigger>
                  <SelectContent>{(sectors ?? []).map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div><Label>Descrição</Label><Textarea value={form.description} onChange={(e: any) => setForm({ ...form, description: e.target.value })} /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
              <Button onClick={handleSave}>Criar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
