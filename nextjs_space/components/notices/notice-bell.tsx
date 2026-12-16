'use client'

import Link from 'next/link'
import { Bell, Check, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { NoticeCard } from '@/components/notices/notice-card'
import { useNotices } from '@/components/notices/notices-provider'
import { noticeType } from '@/lib/notices'

/** Sininho da Central de Avisos, no topo do sistema. */
export function NoticeBell() {
  const { pending, recent, canSend, confirm } = useNotices()
  const count = pending.length

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={count ? `Central de avisos, ${count} pendente(s)` : 'Central de avisos'}>
          <Bell className="h-5 w-5" />
          {count > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-none text-destructive-foreground">
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <p className="text-sm font-semibold">Central de avisos</p>
          {canSend && (
            <Link href="/avisos" className="flex items-center gap-1 text-xs text-primary hover:underline">
              <Settings2 className="h-3.5 w-3.5" /> Gerenciar
            </Link>
          )}
        </div>

        <div className="max-h-[26rem] overflow-y-auto">
          {pending.length === 0 && recent.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhum aviso no momento.</p>
          )}

          {pending.map((n) => (
            <div key={n.id} className="relative border-b px-4 py-3 pl-5 last:border-b-0">
              <span className={`absolute inset-y-0 left-0 w-1 ${noticeType(n.type).bar}`} />
              <NoticeCard notice={n} />
              <Button size="sm" variant="outline" className="mt-3 h-7 gap-1" onClick={() => confirm(n.id)}>
                <Check className="h-3.5 w-3.5" /> Entendi
              </Button>
            </div>
          ))}

          {recent.length > 0 && (
            <div className="bg-muted/40">
              <p className="px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Confirmados</p>
              {recent.map((n) => (
                <div key={n.id} className="flex items-center gap-2 px-4 py-1.5 text-sm text-muted-foreground">
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate" title={n.message}>{n.title}</span>
                </div>
              ))}
              <div className="h-2" />
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
