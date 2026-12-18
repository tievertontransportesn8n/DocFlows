import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { PaymentAgentsManagement } from '@/components/payments/payment-agents-management'

export const dynamic = 'force-dynamic'

export default async function PaymentAgentsPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <PaymentAgentsManagement />
}
