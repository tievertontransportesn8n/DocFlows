import { redirect } from 'next/navigation'
import { getTicketUser } from '@/lib/ticket-service'
import { TicketDetail } from '@/components/tickets/ticket-detail'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await getTicketUser()
  if (!user) redirect('/')
  const { id } = await params
  return <TicketDetail key={id} id={id} />
}
