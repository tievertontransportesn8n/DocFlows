import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Folder } from 'lucide-react'
import { Topbar } from '@/components/layout/topbar'
import { canUseModule } from '@/lib/modules'
import { getSessionUser } from '@/lib/permissions'
import { reportSectors } from '@/lib/reports'
import { getCurrentUser } from '@/lib/screen-access'

export const dynamic = 'force-dynamic'

export default async function ReportsPage() {
  const user = await getCurrentUser()
  if (!user || !canUseModule(await getSessionUser(), 'RELATORIOS')) redirect('/')
  const sectors = await reportSectors(user)

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1200px] space-y-6 p-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">Relatórios</h1>
          <p className="text-sm text-muted-foreground">Escolha um setor.</p>
        </div>
        {sectors.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {sectors.map((s) => (
              <li key={s.id}>
                <Link href={`/relatorios/${s.slug}`} className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50">
                  <Folder className="h-5 w-5 text-primary" /> <span className="font-medium">{s.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">Nenhum relatório liberado para você.</p>
        )}
      </div>
    </div>
  )
}
