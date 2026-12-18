import { redirect } from 'next/navigation'
import { getPaymentUser } from '@/lib/payment-service'
import { NewPaymentForm } from '@/components/payments/new-payment-form'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const user = await getPaymentUser()
  if (!user) redirect('/')
  return <NewPaymentForm />
}
