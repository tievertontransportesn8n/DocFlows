'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSession } from 'next-auth/react'
import { canUseModule } from '@/lib/modules'
import { Bell, Check, Clock, PictureInPicture2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReminderDialog } from '@/components/reminders/reminder-dialog'
import {
  DEFAULT_SOUND, Reminder, ReminderSettings, SoundId, fireTime, formatWhen, loadReminders, loadSettings, makeReminder,
  newJitter, playChime, saveReminders, saveSettings, unlockAudio,
} from '@/lib/reminders'
import { track } from '@/lib/track'

type Ctx = {
  reminders: Reminder[]
  activeCount: number
  settings: ReminderSettings
  notifPermission: NotificationPermission | 'unsupported'
  add: (message: string, dueAt: number, about?: string) => void
  update: (id: string, patch: Partial<Pick<Reminder, 'message' | 'about' | 'dueAt'>>) => void
  remove: (id: string) => void
  complete: (id: string) => void
  snooze: (id: string, minutes: number) => void
  setMuted: (muted: boolean) => void
  setSound: (id: SoundId) => void
  requestNotifPermission: () => Promise<void>
  testSound: (id?: SoundId) => void
  /** Abre o modal "Novo lembrete" em qualquer tela (atalho Ctrl+Shift+9) */
  openNew: () => void
  newOpen: boolean
  setNewOpen: (v: boolean) => void
}

const RemindersContext = createContext<Ctx | null>(null)

export function useReminders() {
  const c = useContext(RemindersContext)
  if (!c) throw new Error('useReminders fora do RemindersProvider')
  return c
}

// Timer em Web Worker: não sofre o throttle (1x/min) de abas em segundo plano.
function createTicker(onTick: () => void): () => void {
  let worker: Worker | null = null
  let url: string | null = null
  let fallback: ReturnType<typeof setInterval> | null = null
  try {
    url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),2000)'], { type: 'text/javascript' }))
    worker = new Worker(url)
    worker.onmessage = onTick
  } catch {
    fallback = setInterval(onTick, 2000)
  }
  return () => {
    worker?.terminate()
    if (url) URL.revokeObjectURL(url)
    if (fallback) clearInterval(fallback)
  }
}

// Só o horário vai para o log: o texto do lembrete é pessoal e fica no navegador.
const trackReminder = (action: string, dueAt?: number) => track(action, undefined, dueAt ? `Horário: ${formatWhen(dueAt)}` : undefined)

export function RemindersProvider({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const u = session?.user as any
  const uid: string | null = canUseModule(u, 'LEMBRETES') ? u.id : null

  const [reminders, setReminders] = useState<Reminder[]>([])
  const [settings, setSettings] = useState<ReminderSettings>({ muted: false, sound: DEFAULT_SOUND })
  const [notifPermission, setNotifPermission] = useState<Ctx['notifPermission']>('default')
  const [newOpen, setNewOpen] = useState(false)
  const [pip, setPip] = useState<Window | null>(null)
  const uidRef = useRef(uid)
  const settingsRef = useRef(settings)
  uidRef.current = uid
  settingsRef.current = settings

  // Carrega do localStorage
  useEffect(() => {
    if (!uid) return
    setReminders(loadReminders(uid))
    setSettings(loadSettings(uid))
    setNotifPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  }, [uid])

  // Sincroniza entre abas
  useEffect(() => {
    if (!uid) return
    const onStorage = (e: StorageEvent) => {
      if (e.key?.startsWith('docflows:reminders:settings:')) setSettings(loadSettings(uid))
      else if (e.key?.startsWith('docflows:reminders:')) setReminders(loadReminders(uid))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [uid])

  // Destrava o áudio na primeira interação (política de autoplay)
  useEffect(() => {
    const h = () => { unlockAudio(settingsRef.current.sound) }
    window.addEventListener('pointerdown', h, { once: true })
    window.addEventListener('keydown', h, { once: true })
    return () => { window.removeEventListener('pointerdown', h); window.removeEventListener('keydown', h) }
  }, [])

  const commit = useCallback((fn: (prev: Reminder[]) => Reminder[]) => {
    const id = uidRef.current
    if (!id) return
    // Lê sempre do storage para não sobrescrever alterações feitas em outra aba
    const next = fn(loadReminders(id))
    saveReminders(id, next)
    setReminders(next)
  }, [])

  // Verificação periódica + ao voltar o foco
  useEffect(() => {
    if (!uid) return
    const check = () => {
      const id = uidRef.current
      if (!id) return
      const now = Date.now()
      const stored = loadReminders(id)
      const due = stored.filter((r) => r.status === 'ACTIVE' && !r.fired && fireTime(r) <= now)
      if (!due.length) return
      const ids = new Set(due.map((r) => r.id))
      const next = stored.map((r) => (ids.has(r.id) ? { ...r, fired: true } : r))
      saveReminders(id, next)
      setReminders(next)
      if (!settingsRef.current.muted) playChime(settingsRef.current.sound)
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        for (const r of due) {
          try {
            const n = new Notification('🔔 Lembrete', { body: r.message, tag: r.id, requireInteraction: true })
            n.onclick = () => { window.focus(); n.close() }
          } catch {}
        }
      }
    }
    check()
    const stop = createTicker(check)
    const onVis = () => { if (!document.hidden) check() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('focus', check)
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('focus', check) }
  }, [uid])

  // Atalho global Ctrl+Shift+9
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === '9' || e.key === '(' || e.code === 'Digit9')) {
        if (!uidRef.current) return
        e.preventDefault()
        setNewOpen(true)
      }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  const add = useCallback((message: string, dueAt: number, about?: string) => {
    commit((p) => [...p, makeReminder(message, dueAt, about)])
    trackReminder('REMINDER_CREATE', dueAt)
  }, [commit])

  const dueAtOf = (id: string) => (uidRef.current ? loadReminders(uidRef.current).find((r) => r.id === id)?.dueAt : undefined)

  const update: Ctx['update'] = useCallback((id, patch) => {
    commit((p) => p.map((r) => {
      if (r.id !== id) return r
      const timeChanged = patch.dueAt !== undefined && patch.dueAt !== r.dueAt
      return { ...r, ...patch, ...(timeChanged ? { fired: false, jitterMs: newJitter(), status: 'ACTIVE' as const, doneAt: undefined } : {}) }
    }))
    trackReminder('REMINDER_UPDATE', patch.dueAt ?? dueAtOf(id))
  }, [commit])

  const remove = useCallback((id: string) => {
    const dueAt = dueAtOf(id)
    commit((p) => p.filter((r) => r.id !== id))
    trackReminder('REMINDER_DELETE', dueAt)
  }, [commit])

  const complete = useCallback((id: string) => {
    commit((p) => p.map((r) => (r.id === id ? { ...r, status: 'DONE' as const, doneAt: Date.now() } : r)))
    trackReminder('REMINDER_COMPLETE', dueAtOf(id))
  }, [commit])

  const snooze = useCallback((id: string, minutes: number) => {
    commit((p) => p.map((r) => (r.id === id
      ? { ...r, dueAt: Date.now() + minutes * 60_000, jitterMs: newJitter(), fired: false, status: 'ACTIVE' as const }
      : r)))
    trackReminder('REMINDER_SNOOZE', dueAtOf(id))
  }, [commit])

  const setMuted = useCallback((muted: boolean) => {
    const s = { ...settingsRef.current, muted }
    setSettings(s)
    if (uidRef.current) saveSettings(uidRef.current, s)
  }, [])

  const setSound = useCallback((sound: SoundId) => {
    const s = { ...settingsRef.current, sound }
    setSettings(s)
    if (uidRef.current) saveSettings(uidRef.current, s)
    unlockAudio(sound).then(() => playChime(sound))
  }, [])

  const requestNotifPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return
    const p = await Notification.requestPermission()
    setNotifPermission(p)
  }, [])

  const testSound = useCallback((id?: SoundId) => {
    const sid = id ?? settingsRef.current.sound
    unlockAudio(sid).then(() => playChime(sid))
  }, [])

  const activeCount = useMemo(() => reminders.filter((r) => r.status === 'ACTIVE').length, [reminders])
  const alerts = useMemo(
    () => reminders.filter((r) => r.status === 'ACTIVE' && r.fired).sort((a, b) => fireTime(a) - fireTime(b)),
    [reminders],
  )

  // Fecha a janela PiP quando não há mais alertas
  useEffect(() => {
    if (pip && alerts.length === 0) { pip.close(); setPip(null) }
  }, [alerts.length, pip])

  const openPip = useCallback(async () => {
    const dpip = (window as any).documentPictureInPicture
    if (!dpip) return
    try {
      const w: Window = await dpip.requestWindow({ width: 380, height: 260 })
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => w.document.head.appendChild(n.cloneNode(true)))
      w.document.documentElement.className = document.documentElement.className
      w.document.body.className = 'bg-background text-foreground'
      w.addEventListener('pagehide', () => setPip(null))
      setPip(w)
    } catch {}
  }, [])

  const canPip = typeof window !== 'undefined' && 'documentPictureInPicture' in window

  const value: Ctx = {
    reminders, activeCount, settings, notifPermission, add, update, remove, complete, snooze,
    setMuted, setSound, requestNotifPermission, testSound, openNew: () => setNewOpen(true), newOpen, setNewOpen,
  }

  const alertList = (
    <div className="flex flex-col gap-3">
      {alerts.map((r) => (
        <AlertCard key={r.id} r={r} onDone={() => complete(r.id)} onSnooze={(m) => snooze(r.id, m)} />
      ))}
    </div>
  )

  return (
    <RemindersContext.Provider value={value}>
      {children}
      <ReminderDialog open={newOpen} onOpenChange={setNewOpen} onSave={(d) => add(d.message, d.dueAt, d.about)} />
      {alerts.length > 0 && !pip && (
        <div
          role="alertdialog"
          aria-label="Lembrete"
          className="fixed bottom-4 right-4 z-[200] w-[calc(100vw-2rem)] max-w-sm max-h-[80vh] overflow-auto"
        >
          {alertList}
          {canPip && (
            <button
              onClick={openPip}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-neutral-800 px-3 py-1.5 text-xs text-white hover:bg-black/80"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" /> Manter sobre outras janelas
            </button>
          )}
        </div>
      )}
      {pip && createPortal(<div className="p-3">{alertList}</div>, pip.document.body)}
    </RemindersContext.Provider>
  )
}

function AlertCard({ r, onDone, onSnooze }: { r: Reminder; onDone: () => void; onSnooze: (m: number) => void }) {
  return (
    <div className="animate-in fade-in rounded-lg border border-neutral-800 bg-neutral-900 p-4 text-neutral-100 shadow-lg">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-neutral-800 text-primary">
          <Bell className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Lembrete</p>
          <p className="flex items-center gap-1 text-[11px] text-neutral-400"><Clock className="h-3 w-3" />{formatWhen(r.dueAt)}</p>
        </div>
      </div>
      {r.about && <p className="mb-1 text-xs text-neutral-400">Sobre: {r.about}</p>}
      <p className="mb-3 whitespace-pre-wrap break-words text-sm">{r.message}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={onDone}>
          <Check className="mr-1 h-4 w-4" /> Concluir
        </Button>
        <Button size="sm" variant="outline" className="border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-white" onClick={() => onSnooze(5)}>Adiar 5 min</Button>
        <Button size="sm" variant="outline" className="border-neutral-700 bg-transparent text-neutral-300 hover:bg-neutral-800 hover:text-white" onClick={() => onSnooze(15)}>Adiar 15 min</Button>
      </div>
    </div>
  )
}
