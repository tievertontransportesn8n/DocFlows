'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { NoticeCard } from '@/components/notices/notice-card'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useReminders } from '@/components/reminders/reminders-provider'
import { playChime, unlockAudio } from '@/lib/reminders'
import { MyNotice, MyNoticesResponse, noticeType } from '@/lib/notices'

type Ctx = {
  pending: MyNotice[]
  recent: MyNotice[]
  canSend: boolean
  confirm: (id: number) => Promise<void>
  refresh: () => Promise<void>
}

const NoticesContext = createContext<Ctx | null>(null)

const EMPTY: Ctx = { pending: [], recent: [], canSend: false, confirm: async () => {}, refresh: async () => {} }

/** Sem o provider (ex.: recarga parcial em desenvolvimento) devolve vazio em vez de derrubar o menu. */
export function useNotices(): Ctx {
  return useContext(NoticesContext) ?? EMPTY
}

const POLL_MS = 15_000
const SHOWN_KEY = 'docflows:notices:shown'
const ANNOUNCED_KEY = 'docflows:notices:announced'
const SEVERITY = ['URGENTE', 'MANUTENCAO', 'ATENCAO', 'INFO']

function readIds(key: string): Set<number> {
  try { return new Set<number>(JSON.parse(sessionStorage.getItem(key) ?? '[]')) } catch { return new Set() }
}
const readShown = () => readIds(SHOWN_KEY)

export function NoticesProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession()
  const { settings } = useReminders()
  const [data, setData] = useState<MyNoticesResponse>({ canSend: false, pending: [], recent: [] })
  // Avisos que já abriram no centro da tela nesta aba (não reabrem a cada consulta).
  const [shown, setShown] = useState<Set<number>>(new Set())

  useEffect(() => { setShown(readShown()) }, [])

  // Avisa (som + notificação do sistema) uma única vez por aviso novo nesta aba.
  // Usa o toque escolhido nos Lembretes e respeita o botão de silenciar.
  const announced = useRef<Set<number> | null>(null)
  useEffect(() => {
    if (!announced.current) announced.current = readIds(ANNOUNCED_KEY)
    const fresh = data.pending.filter((n) => !announced.current!.has(n.id))
    if (!fresh.length) return
    fresh.forEach((n) => announced.current!.add(n.id))
    try { sessionStorage.setItem(ANNOUNCED_KEY, JSON.stringify([...announced.current])) } catch {}

    if (!settings.muted) unlockAudio(settings.sound).then(() => playChime(settings.sound))
    // Com a aba escondida o popup não é visto: usa a notificação do sistema, se liberada.
    if (document.hidden && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      for (const n of fresh.slice(0, 3)) {
        try {
          const note = new Notification(`📢 ${n.title}`, { body: n.message, tag: `notice-${n.id}`, requireInteraction: true })
          note.onclick = () => { window.focus(); note.close() }
        } catch {}
      }
    }
  }, [data.pending, settings.muted, settings.sound])

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/notices/mine', { cache: 'no-store' })
      if (res.ok) setData(await res.json())
    } catch {}
  }, [])

  useEffect(() => {
    if (status !== 'authenticated') return
    refresh()
    const timer = setInterval(() => { if (!document.hidden) refresh() }, POLL_MS)
    const onVisible = () => { if (!document.hidden) refresh() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible) }
  }, [status, refresh])

  const markShown = useCallback((id: number) => {
    setShown((prev) => {
      const next = new Set(prev).add(id)
      try { sessionStorage.setItem(SHOWN_KEY, JSON.stringify([...next])) } catch {}
      return next
    })
  }, [])

  const confirm = useCallback(async (id: number) => {
    // Atualiza a tela já; se o servidor falhar, a próxima consulta traz o aviso de volta.
    setData((d) => {
      const n = d.pending.find((x) => x.id === id)
      return {
        ...d,
        pending: d.pending.filter((x) => x.id !== id),
        recent: n ? [{ ...n, readAt: new Date().toISOString() }, ...d.recent].slice(0, 5) : d.recent,
      }
    })
    try { await fetch(`/api/notices/${id}/read`, { method: 'POST' }) } catch {}
  }, [])

  const popup = useMemo(
    () => data.pending
      .filter((n) => !shown.has(n.id))
      .sort((a, b) => SEVERITY.indexOf(a.type) - SEVERITY.indexOf(b.type) || +new Date(b.createdAt) - +new Date(a.createdAt))[0] ?? null,
    [data.pending, shown],
  )

  return (
    <NoticesContext.Provider value={{ pending: data.pending, recent: data.recent, canSend: data.canSend, confirm, refresh }}>
      {children}
      <Dialog open={!!popup} onOpenChange={(open) => { if (!open && popup) markShown(popup.id) }}>
        <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
          {popup && (
            <>
              <div className={`h-1.5 ${noticeType(popup.type).bar}`} />
              <div className="p-6">
                <DialogTitle className="sr-only">{popup.title}</DialogTitle>
                <DialogDescription className="sr-only">Aviso da Central de Avisos</DialogDescription>
                <NoticeCard notice={popup} large />
                <div className="mt-6 flex justify-end gap-2">
                  <Button variant="outline" onClick={() => markShown(popup.id)}>Ver depois</Button>
                  <Button onClick={() => { markShown(popup.id); confirm(popup.id) }}>Entendi</Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </NoticesContext.Provider>
  )
}
