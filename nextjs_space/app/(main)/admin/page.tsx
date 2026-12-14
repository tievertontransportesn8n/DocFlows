import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { AdminDashboardPage } from '@/components/admin/admin-dashboard'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <AdminDashboardPage />
}
