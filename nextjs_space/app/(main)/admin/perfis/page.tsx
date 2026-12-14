import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { prisma } from '@/lib/db'
import { PermissionsView } from '@/components/admin/permissions-view'

export const dynamic = 'force-dynamic'

export default async function ProfilesPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')

  const roles = await prisma.role.findMany({ orderBy: { id: 'asc' } })
  return <PermissionsView roles={roles as any} />
}
