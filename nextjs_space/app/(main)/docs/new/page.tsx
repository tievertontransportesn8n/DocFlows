import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { redirect } from 'next/navigation'
import { NewDocumentEditor } from '@/components/docs/new-document-editor'

export const dynamic = 'force-dynamic'

export default async function NewDocPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  const user = session.user as any
  if (!user.canCreateDocs) redirect('/')

  const sectors = await prisma.sector.findMany({ orderBy: { name: 'asc' } })
  const coordinations = await prisma.coordination.findMany({ orderBy: { name: 'asc' } })

  return <NewDocumentEditor sectors={sectors as any} coordinations={coordinations as any} />
}
