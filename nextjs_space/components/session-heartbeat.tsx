'use client'

import { useEffect } from 'react'

/** Sinal de presença usado para calcular o tempo de sessão nos logs. */
export function SessionHeartbeat() {
  useEffect(() => {
    const beat = () => { fetch('/api/logs/heartbeat', { method: 'POST' }).catch(() => {}) }
    const onVisible = () => { if (!document.hidden) beat() }
    beat()
    const timer = setInterval(beat, 60_000)
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [])
  return null
}
