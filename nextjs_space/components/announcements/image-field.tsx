'use client'

import { useRef, useState } from 'react'
import { ImagePlus, Loader2 } from 'lucide-react'
import { uploadImage } from '@/components/announcements/upload-image'
import { Button } from '@/components/ui/button'
import { IMAGE_MAX_MB, IMAGE_PATH, IMAGE_TYPES } from '@/lib/announcements'

type Props = { imageId: string | null; hint: string; onChange: (id: string | null) => void; onUploading: (busy: boolean) => void }

/** Envio de uma única imagem, por clique ou arrastando o arquivo. */
export function ImageField({ imageId, hint, onChange, onUploading }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  async function send(file?: File) {
    if (!file || busy) return
    setBusy(true)
    onUploading(true)
    const id = await uploadImage(file)
    if (id) onChange(id)
    setBusy(false)
    onUploading(false)
  }

  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void send(e.dataTransfer.files[0]) }}>
      {imageId ? (
        <div className="space-y-2">
          <img src={IMAGE_PATH + imageId} alt="Imagem enviada" className="max-h-64 w-full rounded-md border bg-muted object-contain" />
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Enviando...' : 'Trocar imagem'}</Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => onChange(null)}>Remover</Button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={() => input.current?.click()}
          className="flex w-full flex-col items-center gap-1 rounded-md border border-dashed border-input px-4 py-8 text-sm transition-colors hover:bg-muted/50">
          {busy ? <Loader2 className="mb-1 h-6 w-6 animate-spin text-muted-foreground" /> : <ImagePlus className="mb-1 h-6 w-6 text-muted-foreground" />}
          <span className="font-medium">{busy ? 'Enviando...' : 'Clique ou arraste a imagem'}</span>
          <span className="text-xs text-muted-foreground">{hint} Até {IMAGE_MAX_MB} MB.</span>
        </button>
      )}
      <input ref={input} type="file" hidden accept={IMAGE_TYPES.join(',')} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
