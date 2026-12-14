import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { CATEGORIES } from '@/lib/constants'
import { redirect } from 'next/navigation'
import { HomeContent } from '@/components/home-content'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = { name: session.user?.name ?? '', role: (session.user as any)?.role ?? '' }

  const recentDocs = await prisma.document.findMany({
    where: { status: 'PUBLICADO' },
    orderBy: { updatedAt: 'desc' },
    take: 6,
    include: { author: { select: { name: true } } },
  })

  const countsByCategory = await prisma.document.groupBy({
    by: ['category'],
    where: { status: 'PUBLICADO' },
    _count: true,
  })

  const categoryCounts = CATEGORIES.map((cat) => ({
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
