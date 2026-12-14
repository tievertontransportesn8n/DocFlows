import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { SectorsManagement } from '@/components/admin/sectors-management'

export const dynamic = 'force-dynamic'

export default async function SectorsPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <SectorsManagement />
}
