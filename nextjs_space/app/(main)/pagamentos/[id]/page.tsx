import { redirect } from 'next/navigation'
import { getPaymentUser } from '@/lib/payment-service'
import { PaymentDetail } from '@/components/payments/payment-detail'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await getPaymentUser()
  if (!user) redirect('/')
  const { id } = await params
  return <PaymentDetail key={id} id={id} />
}
