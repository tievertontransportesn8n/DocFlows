'use client'

import { SessionProvider } from 'next-auth/react'
import { RemindersProvider } from '@/components/reminders/reminders-provider'
import { SessionHeartbeat } from '@/components/session-heartbeat'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <SessionHeartbeat />
      <RemindersProvider>{children}</RemindersProvider>
    </SessionProvider>
  )
}
