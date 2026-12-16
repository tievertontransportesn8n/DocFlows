'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { usePathname, useRouter } from 'next/navigation'
import { useReminders } from '@/components/reminders/reminders-provider'
import { playChime, unlockAudio } from '@/lib/reminders'
import type { TicketAlert, TicketAlertsResponse } from '@/lib/ticket-alerts'

type Ctx = TicketAlertsResponse & { markRead: (alerts: TicketAlert[]) => void }
const EMPTY: Ctx = { pending: [], recent: [], markRead: () => {} }
const TicketAlertsContext = createContext<Ctx>(EMPTY)
export const useTicketAlerts = () => useContext(TicketAlertsContext)

const POLL_MS = 15_000
const ANNOUNCED_KEY = 'docflows:ticket-alerts:announced'

/** Guardado no navegador, e não na aba: com várias abas abertas, só uma toca. */
function takeFresh(alerts: TicketAlert[]): TicketAlert[] {
  try {
    const announced: number[] = JSON.parse(localStorage.getItem(ANNOUNCED_KEY) ?? '[]')
    const fresh = alerts.filter((a) => !announced.includes(a.id))
    if (fresh.length) localStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...announced, ...fresh.map((a) => a.id)].slice(-300)))
    return fresh
  } catch {
    return []
  }
}

/** Avisos de chamados: consulta, som e leitura. A lista aparece no sininho (NoticeBell). */
export function TicketAlertsProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession()
  const { settings } = useReminders()
  const router = useRouter()
  const openTicket = Number(usePathname()?.match(/^\/chamados\/(\d+)$/)?.[1] ?? 0)
  const [data, setData] = useState<TicketAlertsResponse>({ pending: [], recent: [] })

  useEffect(() => {
    if (status !== 'authenticated') return
    const refresh = async () => {
      try {
        const res = await fetch('/api/tickets/alerts', { cache: 'no-store' })
        if (res.ok) setData(await res.json())
      } catch {}
    }
    refresh()
    // Consulta também com a aba em segundo plano: é quando o som mais faz falta.
    const timer = setInterval(refresh, POLL_MS)
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [status])

  const markRead = useCallback((alerts: TicketAlert[]) => {
    if (!alerts.length) return
    const ids = alerts.map((a) => a.id)
    const readAt = new Date().toISOString()
    // Atualiza a tela já; se o servidor falhar, a próxima consulta traz o aviso de volta.
    setData((d) => ({
      pending: d.pending.filter((a) => !ids.includes(a.id)),
      recent: [...alerts.map((a) => ({ ...a, readAt })), ...d.recent.filter((a) => !ids.includes(a.id))].slice(0, 5),
    }))
    fetch('/api/tickets/alerts/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {})
  }, [])

  useEffect(() => {
    const fresh = takeFresh(data.pending)
    if (fresh.length) {
      if (!settings.muted) unlockAudio(settings.sound).then(() => playChime(settings.sound))
      if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        for (const a of fresh.slice(0, 3)) {
          try {
            const note = new Notification(a.title, { body: a.ticketTitle, tag: `ticket-alert-${a.id}` })
            note.onclick = () => { window.focus(); router.push(`/chamados/${a.ticketId}`); note.close() }
          } catch {}
        }
      }
    }
    // Quem já está com o chamado na tela não precisa abri-lo pelo sininho.
    if (openTicket && !document.hidden) markRead(data.pending.filter((a) => a.ticketId === openTicket))
  }, [data.pending, openTicket, settings.muted, settings.sound, markRead, router])

  return <TicketAlertsContext.Provider value={{ ...data, markRead }}>{children}</TicketAlertsContext.Provider>
}
