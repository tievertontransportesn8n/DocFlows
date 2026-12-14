import { AuthLayout } from '@/components/layouts/auth-layout'

export default function AuthGroupLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthLayout title="DocFlows" description="Central de Documentação Corporativa">
      {children}
    </AuthLayout>
  )
}
