import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { DataSourceManager } from '@/components/admin/datasource-manager'

export const dynamic = 'force-dynamic'

export default async function IntegrationPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <DataSourceManager />
}
