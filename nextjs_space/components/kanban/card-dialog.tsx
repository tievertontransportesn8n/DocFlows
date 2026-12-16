'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, PRIORITY_LABEL, PROGRESS_LABEL, Priority, Progress, uid } from '@/lib/kanban'

export function CardDialog({
  card, bucketName, onClose, onSave, onDelete,
}: {
  card: Card | null
  bucketName: string
  onClose: () => void
  onSave: (c: Card) => void
  onDelete: (id: string) => void
}) {
  const [draft, setDraft] = useState<Card | null>(card)
  const [newItem, setNewItem] = useState('')

  useEffect(() => { setDraft(card); setNewItem('') }, [card])

  if (!draft) return null
  const set = (patch: Partial<Card>) => setDraft((d) => (d ? { ...d, ...patch } : d))

  function addItem() {
    const text = newItem.trim()
    if (!text) return
    set({ checklist: [...draft!.checklist, { id: uid(), text, done: false }] })
    setNewItem('')
  }

  function save() {
    if (!draft!.title.trim()) return
    onSave({ ...draft!, title: draft!.title.trim() })
    onClose()
  }

  const done = draft.checklist.filter((i) => i.done).length

  return (
    <Dialog open={!!card} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Detalhes da tarefa</DialogTitle>
          <DialogDescription>Lista: {bucketName}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="k-title">Título</Label>
            <Input id="k-title" value={draft.title} maxLength={200} onChange={(e) => set({ title: e.target.value })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Andamento</Label>
              <Select value={draft.progress} onValueChange={(v) => set({ progress: v as Progress })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(PROGRESS_LABEL) as Progress[]).map((k) => <SelectItem key={k} value={k}>{PROGRESS_LABEL[k]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Prioridade</Label>
              <Select value={draft.priority} onValueChange={(v) => set({ priority: v as Priority })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.keys(PRIORITY_LABEL) as Priority[]).map((k) => <SelectItem key={k} value={k}>{PRIORITY_LABEL[k]}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="k-due">Data de conclusão</Label>
            <div className="flex gap-2">
              <Input id="k-due" type="date" value={draft.due ?? ''} onChange={(e) => set({ due: e.target.value || null })} />
              {draft.due && <Button type="button" variant="outline" onClick={() => set({ due: null })}>Limpar</Button>}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="k-notes">Observações</Label>
            <Textarea id="k-notes" rows={3} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Descreva a tarefa" />
          </div>

          <div className="space-y-2">
            <Label>Lista de verificação {draft.checklist.length > 0 && <span className="text-muted-foreground">({done}/{draft.checklist.length})</span>}</Label>
            <ul className="space-y-1.5">
              {draft.checklist.map((it) => (
                <li key={it.id} className="flex items-center gap-2">
                  <Checkbox
                    checked={it.done}
                    onCheckedChange={(v) => set({ checklist: draft.checklist.map((x) => (x.id === it.id ? { ...x, done: v === true } : x)) })}
                  />
                  <span className={`flex-1 break-words text-sm ${it.done ? 'text-muted-foreground line-through' : ''}`}>{it.text}</span>
                  <Button type="button" size="icon" variant="ghost" className="h-7 w-7" aria-label="Remover item"
                    onClick={() => set({ checklist: draft.checklist.filter((x) => x.id !== it.id) })}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Input
                value={newItem}
                placeholder="Adicionar item"
                onChange={(e) => setNewItem(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem() } }}
              />
              <Button type="button" variant="outline" size="icon" onClick={addItem} aria-label="Adicionar item"><Plus className="h-4 w-4" /></Button>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between sm:space-x-0">
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive"
            onClick={() => { if (confirm('Excluir esta tarefa?')) { onDelete(draft.id); onClose() } }}
          >
            <Trash2 className="mr-1 h-4 w-4" /> Excluir
          </Button>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="button" onClick={save} disabled={!draft.title.trim()}>Salvar</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
