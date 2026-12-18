import { notFound, redirect } from 'next/navigation'
import { Topbar } from '@/components/layout/topbar'
import { ManifestosReport } from '@/components/reports/manifestos-report'
import { SqlTableReport } from '@/components/reports/sql-table-report'
import { canUseModule } from '@/lib/modules'
import { getSessionUser } from '@/lib/permissions'
import { visibleReports } from '@/lib/reports'
import { getCurrentUser } from '@/lib/screen-access'

export const dynamic = 'force-dynamic'

export default async function BuiltInReportPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const user = await getCurrentUser()
  if (!user || !canUseModule(await getSessionUser(), 'RELATORIOS')) redirect('/')
  const { slug, id } = await params
  // Só abre se o relatório estiver liberado para a pessoa e pertencer a este setor
  const report = (await visibleReports(user)).find((r) => r.id === Number(id) && r.sector.slug === slug)
  if (!report || (report.kind !== 'MANIFESTOS_REPRESENTANTE' && report.kind !== 'TABELA_SQL')) notFound()

  return (
    <div>
      <Topbar title={report.name} section={report.sector.name} />
      {report.kind === 'TABELA_SQL'
        ? <SqlTableReport reportId={report.id} title={report.name} sector={report.sector.name} />
        : <ManifestosReport reportId={report.id} title={report.name} sector={report.sector.name} />}
    </div>
  )
}
