import { redirect } from 'next/navigation'
import { getSessionUser } from '@/lib/permissions'
import { getActiveAnnouncements } from '@/lib/announcements-server'
import { NewsView } from '@/components/announcements/news-view'

export const dynamic = 'force-dynamic'

export default async function NewsPage() {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  return <NewsView userName={user.name ?? ''} initial={await getActiveAnnouncements()} />
}
