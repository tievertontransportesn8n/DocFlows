import { redirect } from 'next/navigation'
import { getNoticeUser } from '@/lib/notices-server'
import { NoticesAdminView } from '@/components/notices/notices-admin-view'

export const dynamic = 'force-dynamic'

export default async function AvisosPage() {
  const user = await getNoticeUser()
  if (!user) redirect('/login')
  if (!user.canSend) redirect('/')
  return <NoticesAdminView />
}
