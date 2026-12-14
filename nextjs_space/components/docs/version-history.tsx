'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Topbar } from '@/components/layout/topbar'
import { FadeIn, Stagger, StaggerItem } from '@/components/ui/animate'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { History, RotateCcw, Eye } from 'lucide-react'
import { MarkdownRenderer } from '@/components/editor/markdown-renderer'
import { toast } from 'sonner'
import { SafeDate } from '@/components/safe-format'

type Version = {
  id: number; version: number; title: string; content: string; summary: string | null
  changeMessage: string | null; createdAt: string; author: { name: string }
}

export function VersionHistory({ doc, versions, categorySlug, canRestore }: {
  doc: { id: number; title: string; slug: string; currentVersion: number }
  versions: Version[]; categorySlug: string; canRestore: boolean
}) {
  const router = useRouter()
  const [previewVersion, setPreviewVersion] = useState<Version | null>(null)
  const [restoring, setRestoring] = useState(false)

  async function handleRestore(version: number) {
    setRestoring(true)
    try {
      const res = await fetch(`/api/documents/${doc.id}/versions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version }),
      })
      if (!res.ok) { toast.error('Erro ao restaurar'); return }
      toast.success(`Versão ${version} restaurada!`)
      router.push(`/docs/${categorySlug}/${doc.slug}`)
      router.refresh()
    } catch { toast.error('Erro') } finally { setRestoring(false) }
  }

  return (
    <div>
      <Topbar title={`Histórico: ${doc?.title}`} />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2">
            <History className="h-6 w-6 text-primary" /> Histórico de Versões
          </h1>
          <p className="text-muted-foreground text-sm">{doc?.title} — {versions?.length ?? 0} versões</p>
        </FadeIn>

        <Stagger staggerDelay={0.04}>
          <div className="space-y-3">
            {(versions ?? []).map((v: Version) => (
              <StaggerItem key={v.id}>
                <Card className={v.version === doc?.currentVersion ? 'border-primary/30' : ''}>
                  <CardContent className="p-4 flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant={v.version === doc?.currentVersion ? 'default' : 'secondary'} className="text-[10px]">
                          v{v.version}
                        </Badge>
                        {v.version === doc?.currentVersion && <Badge className="text-[10px] bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">Atual</Badge>}
                      </div>
                      <p className="text-sm font-medium">{v.title}</p>
                      {v.changeMessage && <p className="text-sm text-muted-foreground">{v.changeMessage}</p>}
                      <p className="text-xs text-muted-foreground mt-1">{v.author?.name} · <SafeDate date={v.createdAt} options={{ dateStyle: 'medium', timeStyle: 'short' }} /></p>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setPreviewVersion(v)}><Eye className="h-3.5 w-3.5" /></Button>
                      {canRestore && v.version !== doc?.currentVersion && (
                        <Button variant="outline" size="sm" onClick={() => handleRestore(v.version)} disabled={restoring}>
                          <RotateCcw className="mr-1 h-3.5 w-3.5" /> Restaurar
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </StaggerItem>
            ))}
          </div>
        </Stagger>

        <Dialog open={!!previewVersion} onOpenChange={() => setPreviewVersion(null)}>
          <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Versão {previewVersion?.version}: {previewVersion?.title}</DialogTitle></DialogHeader>
            <div className="prose-docflows">
              <MarkdownRenderer content={previewVersion?.content ?? ''} />
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
