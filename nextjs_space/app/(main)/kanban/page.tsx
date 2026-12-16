import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { canUseModule } from '@/lib/modules'
import { KanbanView } from '@/components/kanban/kanban-view'

export const dynamic = 'force-dynamic'

export default async function KanbanPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  if (!canUseModule(session.user as any, 'KANBAN')) redirect('/')
  return <KanbanView />
}
