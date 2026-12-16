export type Reminder = {
  id: string
  message: string
  /** Contexto exibido em "Sobre:" (opcional) */
  about?: string
  /** Horário do disparo (epoch ms) */
  dueAt: number
  /** Disparo efetivo = dueAt + jitter (1–3 s), sorteado ao criar/adiar */
  jitterMs: number
  status: 'ACTIVE' | 'DONE'
  /** Já disparou o alerta (continua ativo até concluir/adiar) */
  fired: boolean
  createdAt: number
  doneAt?: number
}

export const SOUNDS = [
  { id: 'sino', label: 'Sino', desc: 'Sino discreto, dois toques', file: '/sounds/lembrete-chime.wav' },
  { id: 'cristal', label: 'Cristal', desc: 'Arpejo agudo e cintilante', file: '/sounds/lembrete-cristal.wav' },
  { id: 'harpa', label: 'Harpa', desc: 'Notas dedilhadas subindo', file: '/sounds/lembrete-harpa.wav' },
  { id: 'gota', label: 'Gota', desc: "Gota d'água com eco", file: '/sounds/lembrete-gota.wav' },
  { id: 'marimba', label: 'Marimba', desc: 'Madeira macia, duas notas', file: '/sounds/lembrete-marimba.wav' },
  { id: 'aurora', label: 'Aurora', desc: 'Acorde suave que se dissolve', file: '/sounds/lembrete-aurora.wav' },
] as const
export type SoundId = (typeof SOUNDS)[number]['id']
export const DEFAULT_SOUND: SoundId = 'sino'

export type ReminderSettings = { muted: boolean; sound: SoundId }

const KEY = (uid: string) => `docflows:reminders:${uid}`
const SKEY = (uid: string) => `docflows:reminders:settings:${uid}`

export function loadReminders(uid: string): Reminder[] {
  try {
    const raw = localStorage.getItem(KEY(uid))
    const list = raw ? JSON.parse(raw) : []
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function saveReminders(uid: string, list: Reminder[]) {
  try { localStorage.setItem(KEY(uid), JSON.stringify(list)) } catch {}
}

export function loadSettings(uid: string): ReminderSettings {
  try {
    const raw = localStorage.getItem(SKEY(uid))
    const s = { muted: false, sound: DEFAULT_SOUND, ...(raw ? JSON.parse(raw) : {}) }
    if (!SOUNDS.some((x) => x.id === s.sound)) s.sound = DEFAULT_SOUND
    return s
  } catch {
    return { muted: false, sound: DEFAULT_SOUND }
  }
}

export function saveSettings(uid: string, s: ReminderSettings) {
  try { localStorage.setItem(SKEY(uid), JSON.stringify(s)) } catch {}
}

export const newJitter = () => 1000 + Math.floor(Math.random() * 2000)
export const fireTime = (r: Reminder) => r.dueAt + r.jitterMs
export const isOverdue = (r: Reminder, now = Date.now()) => r.status === 'ACTIVE' && fireTime(r) <= now

export function makeReminder(message: string, dueAt: number, about?: string): Reminder {
  return {
    id: crypto.randomUUID(),
    message,
    about,
    dueAt,
    jitterMs: newJitter(),
    status: 'ACTIVE',
    fired: false,
    createdAt: Date.now(),
  }
}

export function tomorrowAt9(): number {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  d.setHours(9, 0, 0, 0)
  return d.getTime()
}

/** epoch -> valor para <input type="datetime-local"> (hora local) */
export function toLocalInput(ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}

export function fromLocalInput(v: string): number | null {
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : null
}

export function formatWhen(ms: number): string {
  return new Date(ms).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

// ---------- Som ----------
let ctx: AudioContext | null = null
const buffers = new Map<string, AudioBuffer>()

async function loadBuffer(id: string) {
  const c = getCtx()
  const def = SOUNDS.find((x) => x.id === id)
  if (!c || !def) return null
  const hit = buffers.get(id)
  if (hit) return hit
  try {
    const res = await fetch(def.file)
    const b = await c.decodeAudioData(await res.arrayBuffer())
    buffers.set(id, b)
    return b
  } catch {
    return null
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  return ctx
}

/** Destrava o AudioContext (após interação do usuário) e pré-carrega o toque escolhido. */
export async function unlockAudio(id: string = DEFAULT_SOUND) {
  const c = getCtx()
  if (!c) return
  try {
    if (c.state === 'suspended') await c.resume()
    await loadBuffer(id)
  } catch {}
}

export async function playChime(id: string = DEFAULT_SOUND) {
  const c = getCtx()
  if (!c) return
  try {
    if (c.state === 'suspended') await c.resume()
    const buffer = buffers.get(id) ?? (await loadBuffer(id))
    if (buffer) {
      const src = c.createBufferSource()
      src.buffer = buffer
      src.connect(c.destination)
      src.start()
    } else {
      // Fallback sintetizado (sino suave) caso o arquivo ainda não tenha carregado
      const t0 = c.currentTime
      for (const [f, d] of [[880, 0], [1318.5, 0.18]] as const) {
        const o = c.createOscillator(); const g = c.createGain()
        o.type = 'sine'; o.frequency.value = f
        g.gain.setValueAtTime(0.0001, t0 + d)
        g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.01)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.4)
        o.connect(g); g.connect(c.destination)
        o.start(t0 + d); o.stop(t0 + d + 1.5)
      }
    }
  } catch {}
}
