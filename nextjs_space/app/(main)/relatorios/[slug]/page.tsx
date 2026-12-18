import { notFound, redirect } from 'next/navigation'
import { Topbar } from '@/components/layout/topbar'
import { ReportList } from '@/components/reports/report-list'
import { canUseModule } from '@/lib/modules'
import { getSessionUser } from '@/lib/permissions'
import { reportSectors, visibleReports } from '@/lib/reports'
import { getCurrentUser } from '@/lib/screen-access'

export const dynamic = 'force-dynamic'

export default async function SectorReportsPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await getCurrentUser()
  if (!user || !canUseModule(await getSessionUser(), 'RELATORIOS')) redirect('/')
  const { slug } = await params
  // Setor sem nada liberado responde como inexistente
  const sector = (await reportSectors(user)).find((s) => s.slug === slug)
  if (!sector) notFound()
  const reports = (await visibleReports(user)).filter((r) => r.sectorId === sector.id)

  return (
    <div>
      <Topbar title={sector.name} />
      <div className="mx-auto max-w-[1200px] space-y-6 p-6">
        <h1 className="font-display text-2xl font-bold tracking-tight">Relatórios · {sector.name}</h1>
        <ReportList reports={reports} sectorSlug={sector.slug} />
      </div>
    </div>
  )
}
