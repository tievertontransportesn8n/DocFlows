import { redirect } from 'next/navigation'
import { getTicketUser } from '@/lib/ticket-service'
import { TicketsView } from '@/components/tickets/tickets-view'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const user = await getTicketUser()
  if (!user) redirect('/')
  return <TicketsView isStaff={user.isStaff} />
}
