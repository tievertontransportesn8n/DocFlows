/** Agendador das atualizações automáticas. Iniciado uma vez por servidor (ver instrumentation.ts). */
import { runDueSchedules } from '@/lib/reports/refresh'

const g = globalThis as unknown as { __reportScheduler?: ReturnType<typeof setInterval> }

export function startReportScheduler() {
  if (g.__reportScheduler) return // o modo de desenvolvimento recarrega módulos: evita agendar duas vezes
  let busy = false
  const tick = async () => {
    if (busy) return
    busy = true
    try { await runDueSchedules() } catch (e: any) { console.error('REPORT_SCHEDULER', e?.message) } finally { busy = false }
  }
  g.__reportScheduler = setInterval(tick, 60_000)
  g.__reportScheduler.unref?.()
  setTimeout(tick, 20_000).unref?.() // confere horários perdidos logo após subir o servidor
}
