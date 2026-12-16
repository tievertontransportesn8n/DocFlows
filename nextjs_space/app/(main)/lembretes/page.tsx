import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { canUseModule } from '@/lib/modules'
import { RemindersView } from '@/components/reminders/reminders-view'

export const dynamic = 'force-dynamic'

export default async function LembretesPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  if (!canUseModule(session.user as any, 'LEMBRETES')) redirect('/')
  return <RemindersView />
}
