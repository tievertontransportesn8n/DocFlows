import { redirect } from 'next/navigation'
import { getPaymentUser } from '@/lib/payment-service'
import { PaymentsView } from '@/components/payments/payments-view'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const user = await getPaymentUser()
  if (!user) redirect('/')
  return <PaymentsView isAgent={user.isAgent} />
}
