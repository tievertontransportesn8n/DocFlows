import { redirect } from 'next/navigation'
import { getTicketUser } from '@/lib/ticket-service'
import { NewTicketChat } from '@/components/tickets/new-ticket-chat'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const user = await getTicketUser()
  if (!user) redirect('/')
  return <NewTicketChat />
}
