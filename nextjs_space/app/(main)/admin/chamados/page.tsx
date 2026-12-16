import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { TicketsAdmin } from '@/components/admin/tickets-admin'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <TicketsAdmin />
}
