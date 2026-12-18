import Link from 'next/link'
import { ArrowRight, ExternalLink, FileBarChart } from 'lucide-react'
import { isBuiltInReport } from '@/lib/report-kinds'

type Item = { id: number; name: string; description: string | null; url: string | null; kind: string; isActive: boolean }

export function ReportList({ reports, sectorSlug }: { reports: Item[]; sectorSlug: string }) {
  if (!reports.length) {
    return <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Nenhum relatório neste setor.</p>
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {reports.map((r) => (
        <li key={r.id} className="flex flex-col gap-2 rounded-xl border bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><FileBarChart className="h-4 w-4" /></span>
            <div className="min-w-0">
              <p className="break-words font-medium">{r.name}{!r.isActive && <span className="ml-2 text-xs text-muted-foreground">(inativo)</span>}</p>
              {r.description && <p className="break-words text-sm text-muted-foreground">{r.description}</p>}
            </div>
          </div>
          {isBuiltInReport(r.kind) ? (
            <Link href={`/relatorios/${sectorSlug}/${r.id}`} className="mt-auto inline-flex items-center gap-1.5 self-end text-sm text-primary hover:underline">
              Abrir <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : r.url ? (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="mt-auto inline-flex items-center gap-1.5 self-end text-sm text-primary hover:underline">
              Abrir <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : (
            <span className="mt-auto self-end text-xs text-muted-foreground">Em preparação</span>
          )}
        </li>
      ))}
    </ul>
  )
}
