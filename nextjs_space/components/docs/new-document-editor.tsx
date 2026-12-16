'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Topbar } from '@/components/layout/topbar'
import { MarkdownRenderer } from '@/components/editor/markdown-renderer'
import { CATEGORIES, VISIBILITY_LABELS } from '@/lib/constants'
import { Save, Eye, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { canUseModule, docModule } from '@/lib/modules'

export function NewDocumentEditor({ sectors, coordinations }: { sectors: any[]; coordinations: any[] }) {
  const router = useRouter()
  const { data: session } = useSession()
  const allowedCategories = CATEGORIES.filter((c) => canUseModule(session?.user as any, docModule(c.value)))
  const searchParams = useSearchParams()
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState(searchParams?.get('category') ?? 'PROJETOS')
  const [visibility, setVisibility] = useState('PUBLICA')
  const [sectorId, setSectorId] = useState('')
  const [coordinationId, setCoordinationId] = useState('')
  const [showPreview, setShowPreview] = useState(true)
  const [saving, setSaving] = useState(false)

  const filteredCoords = sectorId ? (coordinations ?? []).filter((c: any) => c.sectorId === Number(sectorId)) : coordinations

  async function handleSave(status: string) {
    if (!title.trim()) { toast.error('Título é obrigatório'); return }
    setSaving(true)
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, summary, content, category, visibility, sectorId: sectorId || null, coordinationId: coordinationId || null, status }),
      })
      if (!res.ok) { toast.error('Erro ao criar'); return }
      const doc = await res.json()
      toast.success('Documento criado!')
      const catSlug = CATEGORIES.find(c => c.value === category)?.slug ?? 'projetos'
      router.push(`/docs/${catSlug}/${doc.slug}`)
      router.refresh()
    } catch { toast.error('Erro ao criar') } finally { setSaving(false) }
  }

  return (
    <div>
      <Topbar title="Novo Documento" />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <div className="grid md:grid-cols-2 gap-4">
          <div><Label>Título</Label><Input value={title} onChange={(e: any) => setTitle(e.target.value)} placeholder="Título do documento" /></div>
          <div><Label>Resumo</Label><Input value={summary} onChange={(e: any) => setSummary(e.target.value)} placeholder="Breve descrição" /></div>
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

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowPreview(!showPreview)}>
            <Eye className="mr-2 h-3.5 w-3.5" /> {showPreview ? 'Ocultar Preview' : 'Mostrar Preview'}
          </Button>
          <div className="flex-1" />
          <Button variant="outline" onClick={() => handleSave('RASCUNHO')} disabled={saving}><Save className="mr-2 h-4 w-4" /> Salvar Rascunho</Button>
          <Button onClick={() => handleSave('PUBLICADO')} disabled={saving}><FileText className="mr-2 h-4 w-4" /> Publicar</Button>
        </div>

        <div className={`grid ${showPreview ? 'lg:grid-cols-2' : ''} gap-4`}>
          <div>
            <Label className="mb-2 block">Conteúdo (Markdown)</Label>
            <Textarea value={content} onChange={(e: any) => setContent(e.target.value)} className="min-h-[500px] font-mono text-sm" placeholder="Escreva o conteúdo em Markdown..." />
          </div>
          {showPreview && (
            <div>
              <Label className="mb-2 block">Preview</Label>
              <div className="rounded-lg border p-6 min-h-[500px] prose-docflows overflow-auto bg-card"><MarkdownRenderer content={content} /></div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
