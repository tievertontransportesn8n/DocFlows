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

/** Chamados e pagamentos têm numerações próprias: o id sozinho não identifica o aviso. */
const alertKey = (a: TicketAlert) => (a.source === 'payment' ? `p${a.id}` : a.id)
const READ_URL = { ticket: '/api/tickets/alerts/read', payment: '/api/payments/alerts/read' } as const
const byNewest = (a: TicketAlert, b: TicketAlert) => b.createdAt.localeCompare(a.createdAt)

/** Guardado no navegador, e não na aba: com várias abas abertas, só uma toca. */
function takeFresh(alerts: TicketAlert[]): TicketAlert[] {
  try {
    const announced: (number | string)[] = JSON.parse(localStorage.getItem(ANNOUNCED_KEY) ?? '[]')
    const fresh = alerts.filter((a) => !announced.includes(alertKey(a)))
    if (fresh.length) localStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...announced, ...fresh.map(alertKey)].slice(-300)))
    return fresh
  } catch {
    return []
  }
}

/** Avisos de chamados e de pagamentos: consulta, som e leitura. A lista aparece no sininho (NoticeBell). */
export function TicketAlertsProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession()
  const { settings } = useReminders()
  const router = useRouter()
  const pathname = usePathname()
  const [data, setData] = useState<TicketAlertsResponse>({ pending: [], recent: [] })

  useEffect(() => {
    if (status !== 'authenticated') return
    const get = (url: string) => fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() as Promise<TicketAlertsResponse> : null)).catch(() => null)
    const refresh = async () => {
      const [tickets, payments] = await Promise.all([get('/api/tickets/alerts'), get('/api/payments/alerts')])
      if (!tickets && !payments) return
      setData({
        pending: [...(tickets?.pending ?? []), ...(payments?.pending ?? [])].sort(byNewest),
        recent: [...(tickets?.recent ?? []), ...(payments?.recent ?? [])].sort((a, b) => (b.readAt ?? '').localeCompare(a.readAt ?? '')).slice(0, 5),
      })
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
    const keys = alerts.map(alertKey)
    const readAt = new Date().toISOString()
    // Atualiza a tela já; se o servidor falhar, a próxima consulta traz o aviso de volta.
    setData((d) => ({
      pending: d.pending.filter((a) => !keys.includes(alertKey(a))),
      recent: [...alerts.map((a) => ({ ...a, readAt })), ...d.recent.filter((a) => !keys.includes(alertKey(a)))].slice(0, 5),
    }))
    for (const source of ['ticket', 'payment'] as const) {
      const ids = alerts.filter((a) => a.source === source).map((a) => a.id)
      if (ids.length) fetch(READ_URL[source], { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) }).catch(() => {})
    }
  }, [])

  useEffect(() => {
    const fresh = takeFresh(data.pending)
    if (fresh.length) {
      if (!settings.muted) unlockAudio(settings.sound).then(() => playChime(settings.sound))
      if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        for (const a of fresh.slice(0, 3)) {
          try {
            const note = new Notification(a.title, { body: a.ticketTitle, tag: `${a.source}-alert-${a.id}` })
            note.onclick = () => { window.focus(); router.push(a.href); note.close() }
          } catch {}
        }
      }
    }
    // Quem já está com o chamado na tela não precisa abri-lo pelo sininho. Avisos de pagamento
    // ficam no sininho até serem clicados: o som não pode tocar sem o aviso aparecer na lista.
    if (pathname && !document.hidden) markRead(data.pending.filter((a) => a.source === 'ticket' && a.href === pathname))
  }, [data.pending, pathname, settings.muted, settings.sound, markRead, router])

  return <TicketAlertsContext.Provider value={{ ...data, markRead }}>{children}</TicketAlertsContext.Provider>
}
