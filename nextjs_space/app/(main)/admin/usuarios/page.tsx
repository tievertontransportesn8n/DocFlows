import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { UsersManagement } from '@/components/admin/users-management'

export const dynamic = 'force-dynamic'

export default async function UsersPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <UsersManagement />
}
