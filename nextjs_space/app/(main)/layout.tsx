import { redirect } from 'next/navigation'
import { auth } from '@/auth'
import { Providers } from '@/components/providers'
import { Sidebar } from '@/components/layout/sidebar'

// O e-mail fica só no cadastro de usuários (Administração): não é mais pedido ao entrar.
export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user) redirect('/login')

  return (
    <Providers>
      <Sidebar>{children}</Sidebar>
    </Providers>
  )
}
