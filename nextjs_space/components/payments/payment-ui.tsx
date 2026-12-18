'use client'

import { useRef } from 'react'
import { Paperclip, X } from 'lucide-react'
import { toast } from 'sonner'
import { Pill } from '@/components/tickets/ticket-ui'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { formatAmount, paymentStatusInfo } from '@/lib/payments'
import { FILE_TYPES, fileType, MAX_FILE_MB } from '@/lib/tickets'

export { api, formatSize, TicketDate as PaymentDate } from '@/components/tickets/ticket-ui'

export const PaymentStatusPill = ({ value }: { value: string }) => {
  const info = paymentStatusInfo(value)
  return <Pill tone={info.tone}>{info.label}</Pill>
}

/** Valor em reais com locale fixo, igual no servidor e no navegador. */
export const Amount = ({ value, className }: { value: number; className?: string }) => (
  <span className={cn('tabular-nums', className)}>{formatAmount(value)}</span>
)

/** Botões de escolha única, com aria-pressed. Nenhum vem marcado quando value é vazio. */
export function Segmented({ label, value, options, onChange, disabled, invalid }: {
  label: string; value: string; options: [string, string][]; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean
}) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1', invalid && 'border-destructive')}>
      {options.map(([v, l]) => (
        <Button key={v} type="button" size="sm" variant={value === v ? 'default' : 'ghost'} aria-pressed={value === v} disabled={disabled} onClick={() => onChange(v)}>
          {l}
        </Button>
      ))}
    </div>
  )
}

/** Seleção de arquivos com as mesmas regras do servidor. */
export function FileField({ id, files, onChange, max, disabled, invalid }: {
  id: string; files: File[]; onChange: (files: File[]) => void; max: number; disabled?: boolean; invalid?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)

  function add(list: FileList | null) {
    const next = [...files]
    for (const file of Array.from(list ?? [])) {
      if (!fileType(file.name)) toast.error(`O tipo de "${file.name}" não é aceito.`)
      else if (file.size > MAX_FILE_MB * 1048576) toast.error(`"${file.name}" passa de ${MAX_FILE_MB} MB.`)
      else if (next.length >= max) { toast.error(max === 1 ? 'Envie um arquivo só.' : `São até ${max} arquivos.`); break }
      else next.push(file)
    }
    onChange(next)
    if (input.current) input.current.value = ''
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} id={id} type="file" multiple={max > 1} hidden accept={Object.keys(FILE_TYPES).map((e) => `.${e}`).join(',')} onChange={(e) => add(e.target.files)} />
      {files.length < max && (
        <Button type="button" variant="outline" size="sm" disabled={disabled} className={cn(invalid && 'border-destructive')} onClick={() => input.current?.click()}>
          <Paperclip className="mr-1.5 h-3.5 w-3.5" /> {files.length ? 'Adicionar outro' : 'Escolher arquivo'}
        </Button>
      )}
      {files.map((file, i) => (
        <span key={`${file.name}-${i}`} className="inline-flex max-w-[260px] items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-xs">
          <span className="truncate">{file.name}</span>
          <button type="button" disabled={disabled} aria-label={`Remover ${file.name}`} className="rounded-full p-1 hover:bg-background" onClick={() => onChange(files.filter((_, n) => n !== i))}>
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  )
}
