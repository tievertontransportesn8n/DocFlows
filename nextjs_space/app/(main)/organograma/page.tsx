import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { OrganogramaView } from '@/components/organograma/organograma-view'

export const dynamic = 'force-dynamic'

export default async function OrganogramaPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  return <OrganogramaView />
}
