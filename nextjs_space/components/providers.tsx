'use client'

import { SessionProvider } from 'next-auth/react'
import { RemindersProvider } from '@/components/reminders/reminders-provider'
import { NoticesProvider } from '@/components/notices/notices-provider'
import { TicketAlertsProvider } from '@/components/tickets/ticket-alerts-provider'
import { SessionHeartbeat } from '@/components/session-heartbeat'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <SessionHeartbeat />
      <RemindersProvider>
        <NoticesProvider>
          <TicketAlertsProvider>{children}</TicketAlertsProvider>
        </NoticesProvider>
      </RemindersProvider>
    </SessionProvider>
  )
}
