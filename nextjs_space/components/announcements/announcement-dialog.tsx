'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { ImageField } from '@/components/announcements/image-field'
import { RichEditor } from '@/components/announcements/rich-editor'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
  Announcement, AnnouncementKind, KINDS, LINK_MAX, SECONDS_DEFAULT, SECONDS_MAX, SECONDS_MIN, SUMMARY_MAX, TITLE_MAX, isCardLink,
} from '@/lib/announcements'
import { CATEGORIES } from '@/lib/constants'
import { cn } from '@/lib/utils'

const PAGES = [
  { href: '/organograma', label: 'Organograma' },
  { href: '/lembretes', label: 'Lembretes' },
  { href: '/kanban', label: 'Kanban' },
  ...CATEGORIES.map((c) => ({ href: `/docs/${c.slug}`, label: c.label })),
]

/** Data no formato do campo datetime-local, no horário do computador. */
function toInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Data sem alteração volta como estava, para não perder os segundos. */
function toIso(value: string, original?: string | null) {
  return original && toInput(new Date(original)) === value ? original : new Date(value).toISOString()
}

type Props = { announcement: Announcement | null; onClose: () => void; onSaved: () => void }

export function AnnouncementDialog({ announcement, onClose, onSaved }: Props) {
  const [initial] = useState(() => ({
    title: announcement?.title ?? '',
    kind: announcement?.kind ?? (null as AnnouncementKind | null),
    content: announcement?.kind === 'LISTA' ? announcement.content : '',
    summary: announcement?.kind === 'CARD' ? announcement.content : '',
    imageId: announcement?.imageId ?? null,
    linkUrl: announcement?.linkUrl ?? '',
    scheduled: !!announcement,
    startsAt: announcement ? toInput(new Date(announcement.startsAt)) : '',
    expires: !!announcement?.expiresAt,
    expiresAt: announcement?.expiresAt ? toInput(new Date(announcement.expiresAt)) : '',
    seconds: String(announcement?.displaySeconds ?? SECONDS_DEFAULT),
  }))
  const [form, setForm] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [kindMissing, setKindMissing] = useState(false)
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  function requestClose() {
    if (saving) return
    if (JSON.stringify(form) !== JSON.stringify(initial)) setDiscard(true)
    else onClose()
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!form.kind) { setKindMissing(true); toast.error('Escolha onde a novidade aparece.'); return }
    if (!form.title.trim()) { toast.error(form.kind === 'BANNER' ? 'Informe o nome da imagem.' : 'Informe o título.'); return }
    if (form.kind === 'BANNER' && !form.imageId) { toast.error('Envie a imagem do carrossel.'); return }
    if (form.kind === 'CARD' && !isCardLink(form.linkUrl.trim())) { toast.error('Informe para onde o card deve levar.'); return }
    if (form.scheduled && !form.startsAt) { toast.error('Informe quando a novidade entra em vigor.'); return }
    if (form.expires && !form.expiresAt) { toast.error('Informe quando a novidade expira.'); return }
    setSaving(true)
    const res = await fetch(`/api/admin/announcements${announcement ? `/${announcement.id}` : ''}`, {
      method: announcement ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: form.title,
        kind: form.kind,
        content: form.kind === 'CARD' ? form.summary : form.content,
        imageId: form.imageId,
        linkUrl: form.linkUrl,
        startsAt: form.scheduled ? toIso(form.startsAt, announcement?.startsAt) : null,
        expiresAt: form.expires ? toIso(form.expiresAt, announcement?.expiresAt) : null,
        displaySeconds: form.kind === 'BANNER' ? Number(form.seconds) : undefined,
      }),
    }).catch(() => null)
    setSaving(false)
    if (!res?.ok) {
      const data = await res?.json().catch(() => null)
      toast.error(data?.error ?? 'Não foi possível salvar a novidade.')
      return
    }
    toast.success('Novidade salva')
    onSaved()
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => { if (!open) requestClose() }}>
        <DialogContent className="flex max-h-[94vh] max-w-4xl flex-col gap-0 p-0 outline-none" onInteractOutside={(e) => e.preventDefault()}
          // Sem foco inicial no primeiro tipo: o contorno pareceria uma opção já escolhida.
          onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}>
          <div className="border-b px-6 py-4">
            <DialogTitle>{announcement ? 'Editar novidade' : 'Adicionar novidade'}</DialogTitle>
            <DialogDescription className="mt-1.5">Aparece na página Novidades para todos os usuários.</DialogDescription>
          </div>
          <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <fieldset aria-describedby={kindMissing ? 'an-kind-error' : undefined}>
                <legend className="mb-2 text-sm font-medium">Onde aparece</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {KINDS.map((k) => (
                    <label key={k.value} className={cn(
                      'cursor-pointer rounded-md border px-3 py-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                      form.kind === k.value ? 'border-primary bg-primary/10' : 'hover:bg-muted/50',
                      kindMissing && 'border-destructive',
                    )}>
                      <input type="radio" name="an-kind" className="sr-only" checked={form.kind === k.value} onChange={() => { set({ kind: k.value }); setKindMissing(false) }} />
                      <span className="block text-sm font-medium">{k.label}</span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">{k.description}</span>
                    </label>
                  ))}
                </div>
                {kindMissing && <p id="an-kind-error" className="mt-2 text-sm text-destructive">Escolha uma das opções para continuar.</p>}
              </fieldset>
              <div className="space-y-1.5">
                <Label htmlFor="an-title">{form.kind === 'BANNER' ? 'Nome da imagem' : 'Título'}</Label>
                <Input id="an-title" value={form.title} maxLength={TITLE_MAX} onChange={(e) => set({ title: e.target.value })} />
                {form.kind === 'BANNER' && <p className="text-xs text-muted-foreground">Só para identificar na lista. Não aparece sobre a imagem.</p>}
              </div>
              {form.kind === 'LISTA' && (
                <div className="space-y-1.5">
                  <Label>Descrição</Label>
                  <RichEditor initial={form.content} onChange={(content) => set({ content })} onUploading={setUploading} />
                  <p className="text-xs text-muted-foreground">Cole ou arraste imagens para o texto. Clique em uma imagem para mudar a largura.</p>
                </div>
              )}
              {form.kind === 'CARD' && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="an-link">Ao clicar, levar para</Label>
                    <Input id="an-link" list="an-pages" value={form.linkUrl} maxLength={LINK_MAX} placeholder="/kanban ou https://..." onChange={(e) => set({ linkUrl: e.target.value })} />
                    <datalist id="an-pages">{PAGES.map((p) => <option key={p.href} value={p.href}>{p.label}</option>)}</datalist>
                    <p className="text-xs text-muted-foreground">Escolha uma página do sistema ou cole um endereço, que abre em nova aba.</p>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="an-summary">Resumo (opcional)</Label>
                    <Textarea id="an-summary" rows={2} value={form.summary} maxLength={SUMMARY_MAX} onChange={(e) => set({ summary: e.target.value })} />
                  </div>
                </>
              )}
              {(form.kind === 'BANNER' || form.kind === 'CARD') && (
                <div className="space-y-1.5">
                  <Label>{form.kind === 'BANNER' ? 'Imagem' : 'Imagem de capa (opcional)'}</Label>
                  <ImageField key={form.kind} imageId={form.imageId} onChange={(imageId) => set({ imageId })} onUploading={setUploading}
                    hint={form.kind === 'BANNER' ? 'Use 1600 × 350, com o principal no centro: as bordas podem ser cortadas.' : 'Melhor em 16:9, como 800 × 450.'} />
                </div>
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="an-scheduled">Programar entrada em vigor</Label>
                    <Switch id="an-scheduled" checked={form.scheduled}
                      onCheckedChange={(scheduled) => set({ scheduled, startsAt: form.startsAt || toInput(new Date()) })} />
                  </div>
                  {form.scheduled
                    ? <Input type="datetime-local" aria-label="Entra em vigor em" value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} />
                    : <p className="text-sm text-muted-foreground">Entra em vigor ao salvar.</p>}
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Label htmlFor="an-expires">Definir expiração</Label>
                    <Switch id="an-expires" checked={form.expires} onCheckedChange={(expires) => set({ expires })} />
                  </div>
                  {form.expires
                    ? <Input type="datetime-local" aria-label="Expira em" value={form.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
                    : <p className="text-sm text-muted-foreground">Prazo indefinido.</p>}
                </div>
              </div>
              {form.kind === 'BANNER' && <div className="space-y-1.5">
                <Label htmlFor="an-seconds">Tempo na tela (segundos)</Label>
                <Input id="an-seconds" type="number" required min={SECONDS_MIN} max={SECONDS_MAX} step={1} className="w-28"
                  value={form.seconds} onChange={(e) => set({ seconds: e.target.value })} />
              </div>}
            </div>
            <div className="flex justify-end gap-2 border-t px-6 py-4">
              <Button type="button" variant="outline" onClick={requestClose}>Cancelar</Button>
              <Button type="submit" disabled={saving || uploading}>{saving ? 'Salvando...' : 'Salvar novidade'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={discard} onOpenChange={setDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Descartar alterações?</AlertDialogTitle>
            <AlertDialogDescription>O que você preencheu será perdido.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction onClick={onClose}>Descartar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
