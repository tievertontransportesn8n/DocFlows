import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { SystemLogs } from '@/components/admin/system-logs'

export const dynamic = 'force-dynamic'

export default async function LogsPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <SystemLogs />
}
