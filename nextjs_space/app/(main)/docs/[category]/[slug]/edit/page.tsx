import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { redirect, notFound } from 'next/navigation'
import { getCategoryBySlug } from '@/lib/constants'
import { DocumentEditor } from '@/components/docs/document-editor'

export const dynamic = 'force-dynamic'

export default async function EditDocPage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as any

  const catInfo = getCategoryBySlug(category)
  if (!catInfo) notFound()

  const doc = await prisma.document.findUnique({
    where: { slug },
    include: { author: { select: { id: true, name: true } } },
  })
  if (!doc) notFound()

  const canEdit = user.role === 'ADMIN' || (user.canEditDocs && (String(doc.authorId) === user.id || (user.sectorId && doc.sectorId === user.sectorId)))
  if (!canEdit) redirect(`/docs/${category}/${slug}`)

  const sectors = await prisma.sector.findMany({ orderBy: { name: 'asc' } })
  const coordinations = await prisma.coordination.findMany({ orderBy: { name: 'asc' } })

  return (
    <DocumentEditor
      doc={{ ...doc, createdAt: doc.createdAt.toISOString(), updatedAt: doc.updatedAt.toISOString(), publishedAt: doc.publishedAt?.toISOString() ?? null } as any}
      categorySlug={category}
      sectors={sectors as any}
      coordinations={coordinations as any}
    />
  )
}
