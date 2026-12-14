'use client'

import { useState, useEffect, useCallback } from 'react'
import { Topbar } from '@/components/layout/topbar'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { FadeIn } from '@/components/ui/animate'
import { Building2, Plus } from 'lucide-react'
import { toast } from 'sonner'

export function SectorsManagement() {
  const [sectors, setSectors] = useState<any[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState({ name: '', description: '' })

  const load = useCallback(() => {
    fetch('/api/sectors').then(r => r.json()).then(d => setSectors(d ?? [])).catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])

  async function handleSave() {
    if (!form.name) { toast.error('Nome obrigatório'); return }
    await fetch('/api/sectors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    toast.success('Setor criado')
    setDialogOpen(false)
    setForm({ name: '', description: '' })
    load()
  }

  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2"><Building2 className="h-6 w-6 text-primary" /> Setores</h1>
              <p className="text-muted-foreground text-sm">{sectors?.length ?? 0} setores cadastrados</p>
            </div>
            <Button onClick={() => { setForm({ name: '', description: '' }); setDialogOpen(true) }}><Plus className="mr-2 h-4 w-4" /> Novo Setor</Button>
          </div>
        </FadeIn>
        <FadeIn>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Descrição</TableHead>
                    <TableHead>Coordenações</TableHead>
                    <TableHead>Usuários</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(sectors ?? []).map((s: any) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{s.description ?? '—'}</TableCell>
                      <TableCell>{s._count?.coordinations ?? 0}</TableCell>
                      <TableCell>{s._count?.users ?? 0}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </FadeIn>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Novo Setor</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Nome</Label><Input value={form.name} onChange={(e: any) => setForm({ ...form, name: e.target.value })} /></div>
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
