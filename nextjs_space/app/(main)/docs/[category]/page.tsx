import { auth } from '@/auth'
import { visibleDocsWhere } from '@/lib/permissions'
import { canUseModule, docModule } from '@/lib/modules'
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
  if (!catInfo || !canUseModule(user, docModule(catInfo.value))) redirect('/')

  const where = { AND: [visibleDocsWhere(user), { category: catInfo.value as any }] }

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
