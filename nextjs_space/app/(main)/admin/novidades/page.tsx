import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { AnnouncementsManagement } from '@/components/announcements/announcements-management'

export const dynamic = 'force-dynamic'

export default async function AnnouncementsPage() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') redirect('/')
  return <AnnouncementsManagement />
}
