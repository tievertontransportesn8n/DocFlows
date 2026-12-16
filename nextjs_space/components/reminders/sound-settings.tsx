'use client'

import { BellOff, BellRing, Check, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useReminders } from '@/components/reminders/reminders-provider'
import { SOUNDS } from '@/lib/reminders'
import { cn } from '@/lib/utils'

/** Botão "Som" com painel compacto: ligar/silenciar, escolher o toque e ativar notificações. */
export function SoundSettings() {
  const r = useReminders()
  const muted = r.settings.muted

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="icon" title="Configurar som" aria-label="Configurar som">
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-3">
        <label className="flex items-center justify-between text-sm font-medium">
          Som do alerta
          <Switch checked={!muted} onCheckedChange={(v) => r.setMuted(!v)} aria-label="Ativar som do alerta" />
        </label>

        <ul className={cn('mt-3 space-y-0.5', muted && 'opacity-50')} role="radiogroup" aria-label="Toque do alerta">
          {SOUNDS.map((s) => {
            const selected = r.settings.sound === s.id
            return (
              <li key={s.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  title={s.desc}
                  onClick={() => r.setSound(s.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent',
                    selected && 'font-medium text-primary',
                  )}
                >
                  {s.label}
                  {selected && <Check className="h-4 w-4" />}
                </button>
              </li>
            )
          })}
        </ul>

        <Button variant="ghost" size="sm" className="mt-2 w-full justify-start px-2" onClick={() => r.testSound()}>
          <Volume2 className="mr-2 h-4 w-4" /> Testar som
        </Button>

        <div className="mt-2 border-t pt-2 text-xs text-muted-foreground">
          {r.notifPermission === 'granted' && <p className="flex items-center gap-1.5"><BellRing className="h-3.5 w-3.5" /> Notificações do sistema ativas</p>}
          {r.notifPermission === 'denied' && <p className="flex items-center gap-1.5"><BellOff className="h-3.5 w-3.5" /> Notificações bloqueadas no navegador</p>}
          {r.notifPermission === 'default' && (
            <button type="button" onClick={r.requestNotifPermission} className="text-primary hover:underline">Ativar notificações do sistema</button>
          )}
          {r.notifPermission === 'unsupported' && <p>Notificações indisponíveis neste navegador</p>}
        </div>
      </PopoverContent>
    </Popover>
  )
}
