import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { RemindersView } from '@/components/reminders/reminders-view'

export const dynamic = 'force-dynamic'

export default async function LembretesPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  return <RemindersView />
}
