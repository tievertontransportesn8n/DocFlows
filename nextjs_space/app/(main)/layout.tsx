import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { Providers } from '@/components/providers'
import { Sidebar } from '@/components/layout/sidebar'
import { EmailSetup } from '@/components/profile/email-form'
import { EMAIL_LATER_COOKIE, registeredEmail } from '@/lib/company-email'
import { prisma } from '@/lib/db'

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user) redirect('/login')

  const user = session.user as any
  const row = await prisma.user.findUnique({ where: { id: Number(user.id) }, select: { email: true } })
  const loginKey = `${user.id}-${user.loginId ?? ''}`
  const askEmail = !registeredEmail(row?.email) && (await cookies()).get(EMAIL_LATER_COOKIE)?.value !== loginKey

  return (
    <Providers>
      {askEmail ? <EmailSetup name={user.name ?? ''} loginKey={loginKey} /> : <Sidebar>{children}</Sidebar>}
    </Providers>
  )
}
