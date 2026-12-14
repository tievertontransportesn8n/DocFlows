import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { redirect, notFound } from 'next/navigation'
import { getCategoryBySlug } from '@/lib/constants'
import { DocumentViewer } from '@/components/docs/document-viewer'

export const dynamic = 'force-dynamic'

export default async function DocumentPage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as any

  const catInfo = getCategoryBySlug(category)
  if (!catInfo) notFound()

  const doc = await prisma.document.findUnique({
    where: { slug },
    include: { author: { select: { id: true, name: true } }, sector: true, coordination: true },
  })
  if (!doc) notFound()

  const canEdit = user.role === 'ADMIN' || (user.canEditDocs && (String(doc.authorId) === user.id || (user.sectorId && doc.sectorId === user.sectorId)))

  return (
    <DocumentViewer
      doc={{
        ...doc,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        publishedAt: doc.publishedAt?.toISOString() ?? null,
      } as any}
      categorySlug={category}
      canEdit={canEdit}
    />
  )
}
