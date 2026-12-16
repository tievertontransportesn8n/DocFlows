import { getSessionUser, visibleDocsWhere } from '@/lib/permissions'
import { canUseModule, docModule } from '@/lib/modules'
import { prisma } from '@/lib/db'
import { CATEGORIES } from '@/lib/constants'
import { redirect } from 'next/navigation'
import { HomeContent } from '@/components/home-content'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const current = await getSessionUser()
  if (!current) redirect('/login')
  const user = { name: current.name ?? '', role: current.role }
  const where = { AND: [visibleDocsWhere(current), { status: 'PUBLICADO' as const }] }

  const recentDocs = await prisma.document.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    take: 6,
    include: { author: { select: { name: true } } },
  })

  const countsByCategory = await prisma.document.groupBy({
    by: ['category'],
    where,
    _count: true,
  })

  const categoryCounts = CATEGORIES.filter((cat) => canUseModule(current, docModule(cat.value))).map((cat) => ({
    value: cat.value,
    label: cat.label,
    slug: cat.slug,
    description: cat.description,
    count: countsByCategory.find((c: any) => c.category === cat.value)?._count ?? 0,
  }))

  const serializedDocs = recentDocs.map((d: any) => ({
    id: d.id, title: d.title, slug: d.slug, category: d.category,
    summary: d.summary, status: d.status,
    updatedAt: d.updatedAt?.toISOString?.() ?? String(d.updatedAt),
    author: d.author,
  }))

  return <HomeContent user={user} recentDocs={serializedDocs} categoryCounts={categoryCounts} />
}
