'use client'

import { SessionProvider } from 'next-auth/react'
import { RemindersProvider } from '@/components/reminders/reminders-provider'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <RemindersProvider>{children}</RemindersProvider>
    </SessionProvider>
  )
}
