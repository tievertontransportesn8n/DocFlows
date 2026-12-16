import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { KanbanView } from '@/components/kanban/kanban-view'

export const dynamic = 'force-dynamic'

export default async function KanbanPage() {
  const session = await auth()
  if (!session?.user) redirect('/login')
  return <KanbanView />
}
