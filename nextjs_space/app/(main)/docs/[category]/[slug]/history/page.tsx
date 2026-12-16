import { auth } from '@/auth'
import { canViewDocument } from '@/lib/permissions'
import { prisma } from '@/lib/db'
import { redirect, notFound } from 'next/navigation'
import { getCategoryBySlug } from '@/lib/constants'
import { VersionHistory } from '@/components/docs/version-history'

export const dynamic = 'force-dynamic'

export default async function HistoryPage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as any

  const catInfo = getCategoryBySlug(category)
  if (!catInfo) notFound()

  const doc = await prisma.document.findUnique({ where: { slug } })
  if (!doc || !canViewDocument(user, doc)) notFound()

  const canRestore = user.role === 'ADMIN' || String(doc.authorId) === user.id

  const versions = await prisma.documentVersion.findMany({
    where: { documentId: doc.id },
    orderBy: { version: 'desc' },
    include: { author: { select: { name: true } } },
  })

  return (
    <VersionHistory
      doc={{ id: doc.id, title: doc.title, slug: doc.slug, currentVersion: doc.currentVersion }}
      versions={versions.map((v: any) => ({ ...v, createdAt: v.createdAt.toISOString() }))}
      categorySlug={category}
      canRestore={canRestore}
    />
  )
}
