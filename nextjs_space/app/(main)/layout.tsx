import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { Providers } from '@/components/providers'
import { Sidebar } from '@/components/layout/sidebar'

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user) redirect('/login')

  return (
    <Providers>
      <Sidebar>{children}</Sidebar>
    </Providers>
  )
}
