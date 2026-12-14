import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { redirect } from 'next/navigation'
import { getCategoryBySlug, CATEGORIES } from '@/lib/constants'
import { CategoryDocsList } from '@/components/docs/category-docs-list'

export const dynamic = 'force-dynamic'

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as any

  const catInfo = getCategoryBySlug(category)
  if (!catInfo) redirect('/')

  const where: any = { category: catInfo.value }
  if (user.role !== 'ADMIN') {
    where.OR = [
      { authorId: Number(user.id) },
      { status: 'PUBLICADO', visibility: 'PUBLICA' },
      ...(user.sectorId ? [{ status: 'PUBLICADO', visibility: 'SETOR', sectorId: user.sectorId }] : []),
      ...(user.coordinationId ? [{ status: 'PUBLICADO', visibility: 'COORDENACAO', coordinationId: user.coordinationId }] : []),
    ]
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: { author: { select: { name: true } } },
  })

  const serialized = (docs ?? []).map((d: any) => ({
    ...d,
    createdAt: d?.createdAt?.toISOString?.() ?? '',
    updatedAt: d?.updatedAt?.toISOString?.() ?? '',
  }))

  const catPlain = { value: catInfo.value, label: catInfo.label, slug: catInfo.slug, description: catInfo.description }

  return <CategoryDocsList category={catPlain} docs={serialized as any} canCreate={user.canCreateDocs} />
}
