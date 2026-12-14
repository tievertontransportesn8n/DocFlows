import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { CoordinationsManagement } from '@/components/admin/coordinations-management'

export const dynamic = 'force-dynamic'

export default async function CoordinationsPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <CoordinationsManagement />
}
