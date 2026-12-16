'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Topbar } from '@/components/layout/topbar'
import { MarkdownRenderer } from '@/components/editor/markdown-renderer'
import { CATEGORIES, VISIBILITY_LABELS, STATUS_LABELS } from '@/lib/constants'
import { Save, Eye, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { canUseModule, docModule } from '@/lib/modules'

type Props = {
  doc: any
  categorySlug: string
  sectors: { id: number; name: string }[]
  coordinations: { id: number; name: string; sectorId: number }[]
}

export function DocumentEditor({ doc, categorySlug, sectors, coordinations }: Props) {
  const router = useRouter()
  const { data: session } = useSession()
  const allowedCategories = CATEGORIES.filter((c) => canUseModule(session?.user as any, docModule(c.value)))
  const [title, setTitle] = useState(doc?.title ?? '')
  const [summary, setSummary] = useState(doc?.summary ?? '')
  const [content, setContent] = useState(doc?.content ?? '')
  const [category, setCategory] = useState(doc?.category ?? 'PROJETOS')
  const [visibility, setVisibility] = useState(doc?.visibility ?? 'PUBLICA')
  const [sectorId, setSectorId] = useState(doc?.sectorId ? String(doc.sectorId) : '')
  const [coordinationId, setCoordinationId] = useState(doc?.coordinationId ? String(doc.coordinationId) : '')
  const [status, setStatus] = useState(doc?.status ?? 'RASCUNHO')
  const [showPreview, setShowPreview] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishDialog, setPublishDialog] = useState(false)
  const [changeMessage, setChangeMessage] = useState('')

  const filteredCoords = sectorId ? (coordinations ?? []).filter((c: any) => c.sectorId === Number(sectorId)) : coordinations

  async function handleSave(publishStatus?: string) {
    setSaving(true)
    try {
      const body: any = { title, summary, content, category, visibility, sectorId: sectorId || null, coordinationId: coordinationId || null, status: publishStatus ?? status }
      if (publishStatus === 'PUBLICADO') body.changeMessage = changeMessage || 'Publicação'
      else body.changeMessage = changeMessage || 'Atualização'

      const res = await fetch(`/api/documents/${doc.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) { toast.error('Erro ao salvar'); return }
      toast.success(publishStatus === 'PUBLICADO' ? 'Documento publicado!' : 'Documento salvo!')
      const catSlug = CATEGORIES.find(c => c.value === category)?.slug ?? categorySlug
      router.push(`/docs/${catSlug}/${doc.slug}`)
      router.refresh()
    } catch { toast.error('Erro ao salvar') } finally { setSaving(false); setPublishDialog(false) }
  }

  return (
    <div>
      <Topbar title={`Editando: ${title}`} />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <div className="grid md:grid-cols-2 gap-4">
          <div><Label>Título</Label><Input value={title} onChange={(e: any) => setTitle(e.target.value)} /></div>
          <div><Label>Resumo</Label><Input value={summary} onChange={(e: any) => setSummary(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <Label>Categoria</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{allowedCategories.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label>Visibilidade</Label>
            <Select value={visibility} onValueChange={setVisibility}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(VISIBILITY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {(visibility === 'SETOR' || visibility === 'COORDENACAO') && (
            <div>
              <Label>Setor</Label>
              <Select value={sectorId} onValueChange={(v: string) => { setSectorId(v); setCoordinationId('') }}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{(sectors ?? []).map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
          {visibility === 'COORDENACAO' && (
            <div>
              <Label>Coordenação</Label>
              <Select value={coordinationId} onValueChange={setCoordinationId}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>{filteredCoords.map((c: any) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="flex gap-2 items-center">
          <Button variant="outline" size="sm" onClick={() => setShowPreview(!showPreview)}>
            <Eye className="mr-2 h-3.5 w-3.5" /> {showPreview ? 'Ocultar Preview' : 'Mostrar Preview'}
          </Button>
          <div className="flex-1" />
          <Button variant="outline" onClick={() => handleSave()} disabled={saving}>
            <Save className="mr-2 h-4 w-4" /> Salvar Rascunho
          </Button>
          <Button onClick={() => { setChangeMessage(''); setPublishDialog(true) }} disabled={saving}>
            <FileText className="mr-2 h-4 w-4" /> Publicar
          </Button>
        </div>

        <div className={`grid ${showPreview ? 'lg:grid-cols-2' : ''} gap-4`}>
          <div>
            <Label className="mb-2 block">Conteúdo (Markdown)</Label>
            <Textarea
              value={content}
              onChange={(e: any) => setContent(e.target.value)}
              className="min-h-[500px] font-mono text-sm"
              placeholder="Escreva o conteúdo em Markdown..."
            />
          </div>
          {showPreview && (
            <div>
              <Label className="mb-2 block">Preview</Label>
              <div className="rounded-lg border p-6 min-h-[500px] prose-docflows overflow-auto bg-card">
                <MarkdownRenderer content={content} />
              </div>
            </div>
          )}
        </div>

        <Dialog open={publishDialog} onOpenChange={setPublishDialog}>
          <DialogContent>
            <DialogHeader><DialogTitle>Publicar Documento</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Mensagem de mudança (obrigatória)</Label><Textarea value={changeMessage} onChange={(e: any) => setChangeMessage(e.target.value)} placeholder="Descreva o que mudou nesta versão..." /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPublishDialog(false)}>Cancelar</Button>
              <Button onClick={() => handleSave('PUBLICADO')} disabled={!changeMessage.trim() || saving}>Publicar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
