'use client'

import { useEffect, useMemo, useState } from 'react'
import { Copy, Loader2, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { api, FilePicker, uploadFiles } from '@/components/tickets/ticket-ui'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { formatNote, parseNote, type NoteMode } from '@/lib/note-format'
import { LIMITS } from '@/lib/tickets'

const MODES: [NoteMode, string][] = [['auto', 'Detectar automaticamente'], ['text', 'Só texto'], ['sql', 'Tudo é SQL'], ['code', 'Tudo é código']]

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success('Copiado')
  } catch {
    toast.error('Não foi possível copiar. Selecione o texto e use Ctrl+C.')
  }
}

/** Nota com os trechos de SQL e código em blocos próprios. */
export function NoteBody({ body }: { body: string }) {
  const blocks = useMemo(() => parseNote(body), [body])
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => b.type === 'text' ? (
        <p key={i} className="whitespace-pre-wrap break-words text-sm leading-relaxed">{b.text}</p>
      ) : (
        <div key={i} className="overflow-hidden rounded-lg border bg-background">
          <div className="flex items-center justify-between border-b px-3 py-1 text-xs text-muted-foreground">
            {b.type === 'sql' ? 'SQL' : 'Código'}
            <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => copy(b.text)}><Copy className="mr-1.5 h-3 w-3" /> Copiar</Button>
          </div>
          <pre tabIndex={0} className="max-h-[480px] overflow-auto p-3 font-mono text-xs leading-relaxed"><code>{b.text}</code></pre>
        </div>
      ))}
    </div>
  )
}

/** Campo "Nota": raciocínio da equipe. Não aparece para o solicitante nem vai por e-mail. */
export function NoteForm({ ticketId, onSaved }: { ticketId: number; onSaved: () => Promise<void> }) {
  const [body, setBody] = useState('')
  const [mode, setMode] = useState<NoteMode>('auto')
  const [preview, setPreview] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let stale = false
    const timer = setTimeout(async () => {
      const text = await formatNote(body, mode)
      if (!stale) setPreview(text)
    }, 300)
    return () => { stale = true; clearTimeout(timer) }
  }, [body, mode])
  const hasCode = !!body.trim() && parseNote(preview).some((b) => b.type !== 'text')

  async function save() {
    setSaving(true)
    try {
      const { id } = await api<{ id: number }>(`/api/tickets/${ticketId}/messages`, 'POST', { body, note: true, format: mode })
      const failed = files.length ? await uploadFiles(ticketId, files, id) : []
      setBody('')
      setPreview('')
      setMode('auto')
      setFiles([])
      if (failed.length) toast.warning(`Nota salva, mas estes arquivos não foram enviados: ${failed.join(', ')}`, { duration: 10000 })
      else toast.success('Nota salva')
      await onSaved()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby="note-title" className="space-y-3 rounded-xl border border-dashed border-amber-400 bg-card p-4">
      <div>
        <h2 id="note-title" className="flex items-center gap-1.5 text-sm font-semibold"><Lock className="h-3.5 w-3.5" /> Nota</h2>
        <p className="text-xs text-muted-foreground">Só administradores veem. Não é enviada ao solicitante.</p>
      </div>
      <Textarea
        value={body} rows={5} maxLength={LIMITS.note} disabled={saving} spellCheck={false} aria-labelledby="note-title"
        placeholder="Anote seu raciocínio. SQL e código colados aqui são indentados." onChange={(e) => setBody(e.target.value)}
      />
      {hasCode && (
        <div className="space-y-2 rounded-lg bg-muted p-3">
          <p className="text-xs font-medium text-muted-foreground">Como vai ficar</p>
          <NoteBody body={preview} />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilePicker files={files} onChange={setFiles} disabled={saving} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select value={mode} onValueChange={(v) => setMode(v as NoteMode)} disabled={saving}>
            <SelectTrigger className="w-[230px]" aria-label="Tipo de conteúdo da nota"><SelectValue /></SelectTrigger>
            <SelectContent>{MODES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
          <Button onClick={save} disabled={saving || !body.trim()}>{saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Salvar nota</Button>
        </div>
      </div>
    </section>
  )
}
