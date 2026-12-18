'use client'

import { useEffect, useState } from 'react'
import { Loader2, Play, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { FIELD_TYPES, type FieldType, type ReportField } from '@/lib/reports/fields'

type Props = { report: { id: number; name: string; kind: string } | null; onClose: () => void }

/** Mapeamento por F2: SQL do relatório no banco integrado + rótulo, tipo e visibilidade de cada coluna. */
export function ReportSqlDialog({ report, onClose }: Props) {
  const [sql, setSql] = useState('')
  const [fields, setFields] = useState<ReportField[]>([])
  const [missing, setMissing] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState<'test' | 'save' | null>(null)
  const [message, setMessage] = useState('')
  const [tested, setTested] = useState(false)

  useEffect(() => {
    if (!report) return
    setLoading(true); setMessage(''); setMissing([]); setFields([]); setTested(false)
    fetch(`/api/admin/reports/${report.id}/query`)
      .then((r) => r.json())
      .then((d) => { setSql(d.baseSql ?? ''); setFields(d.fields ?? []) })
      .catch(() => setMessage('Não foi possível carregar o SQL do relatório.'))
      .finally(() => setLoading(false))
  }, [report])

  async function call(method: 'POST' | 'PUT') {
    if (!report) return
    setBusy(method === 'POST' ? 'test' : 'save'); setMessage('')
    const res = await fetch(`/api/admin/reports/${report.id}/query`, {
      method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ baseSql: sql, fields }),
    }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(null)
    if (!res?.ok) { setMessage(body?.error ?? 'Não foi possível concluir.'); return }
    setFields(body.fields)
    if (method === 'POST') {
      setMissing(body.missing ?? [])
      setTested(true)
      toast.success(`Consulta OK: ${body.columns.length} coluna(s)`)
    } else {
      toast.success('SQL e mapeamento salvos')
      onClose()
    }
  }

  const patch = (i: number, p: Partial<ReportField>) => setFields((list) => list.map((f, j) => (j === i ? { ...f, ...p } : f)))
  const builtIn = report?.kind === 'MANIFESTOS_REPRESENTANTE'

  return (
    <Dialog open={!!report} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Mapear SQL — {report?.name}</DialogTitle>
          <DialogDescription>
            Consulta executada no banco integrado, somente leitura. Use <code>$1</code> (data inicial) e <code>$2</code> (data final) para filtrar pelo período escolhido na tela.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rs-sql">SQL do relatório</Label>
              <Textarea id="rs-sql" value={sql} spellCheck={false} rows={12} className="font-mono text-xs"
                onChange={(e) => { setSql(e.target.value); setTested(false) }} />
              {builtIn && <p className="text-xs text-muted-foreground">Este relatório pronto exige as colunas originais (numeroman, empman, dataman, vlr_ctrc, detalhes...). Pode ajustar filtros e regras do SQL, sem remover colunas.</p>}
            </div>

            {message && <p role="alert" className="break-words rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500 dark:text-red-400">{message}</p>}
            {missing.length > 0 && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500 dark:text-red-400">Faltam colunas obrigatórias: {missing.join(', ')}.</p>}

            {fields.length > 0 && (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow><TableHead>Coluna do SQL</TableHead><TableHead>Rótulo na tela</TableHead><TableHead className="w-48">Tipo</TableHead><TableHead className="w-24 text-center">Exibir</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {fields.map((f, i) => (
                      <TableRow key={f.column}>
                        <TableCell className="font-mono text-xs">{f.column}</TableCell>
                        <TableCell><Input value={f.label} maxLength={80} className="h-8" onChange={(e) => patch(i, { label: e.target.value })} /></TableCell>
                        <TableCell>
                          <Select value={f.type} onValueChange={(t) => patch(i, { type: t as FieldType })}>
                            <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                            <SelectContent>{(Object.keys(FIELD_TYPES) as FieldType[]).map((t) => <SelectItem key={t} value={t}>{FIELD_TYPES[t]}</SelectItem>)}</SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-center"><Switch checked={f.visible} onCheckedChange={(v) => patch(i, { visible: v })} aria-label={`Exibir ${f.column}`} /></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {!builtIn && <p className="text-xs text-muted-foreground">O mapeamento define como a tabela do relatório aparece para quem tem acesso.</p>}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="outline" disabled={!sql.trim() || !!busy || loading} onClick={() => void call('POST')}>
            {busy === 'test' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />} Testar consulta
          </Button>
          <Button disabled={!sql.trim() || !!busy || loading || (!builtIn && !tested && fields.length === 0)} onClick={() => void call('PUT')}>
            {busy === 'save' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />} Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
