import { AuthLayout } from '@/components/layouts/auth-layout'

export default function AuthGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthLayout title="ᕮᐯᗩ">
      {children}
    </AuthLayout>
  )
}
