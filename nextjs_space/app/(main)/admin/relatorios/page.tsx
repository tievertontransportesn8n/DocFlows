import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { ReportsManagement } from '@/components/reports/reports-management'

export const dynamic = 'force-dynamic'

export default async function ReportsAdminPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <ReportsManagement />
}
