'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Banknote, Bell, Check, LifeBuoy, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { NoticeCard } from '@/components/notices/notice-card'
import { useNotices } from '@/components/notices/notices-provider'
import { useTicketAlerts } from '@/components/tickets/ticket-alerts-provider'
import { formatDateTime, noticeType } from '@/lib/notices'

const SOURCES = [
  { source: 'ticket', label: 'Chamados', icon: LifeBuoy },
  { source: 'payment', label: 'Pagamentos', icon: Banknote },
] as const

/** Sininho no topo do sistema: avisos da Central e novidades dos chamados e pagamentos. */
export function NoticeBell() {
  const { pending, recent, canSend, confirm } = useNotices()
  const tickets = useTicketAlerts()
  const [open, setOpen] = useState(false)
  const count = pending.length + tickets.pending.length

  return (
    <Popover open={open} onOpenChange={setOpen}>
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
          {count === 0 && recent.length === 0 && tickets.recent.length === 0 && (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhum aviso no momento.</p>
          )}

          {SOURCES.map(({ source, label, icon: Icon }) => {
            const list = tickets.pending.filter((a) => a.source === source)
            if (!list.length) return null
            return (
              <div key={source} className="border-b">
                <div className="flex items-center justify-between px-4 pb-1 pt-3">
                  <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                  <button type="button" className="text-xs text-primary hover:underline" onClick={() => tickets.markRead(list)}>Marcar como lidos</button>
                </div>
                {list.map((a) => (
                  <Link key={a.id} href={a.href} onClick={() => { tickets.markRead([a]); setOpen(false) }} className="flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-muted">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold leading-snug">{a.title}</span>
                      <span className="mt-0.5 block truncate text-sm text-muted-foreground">{a.ticketTitle}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                    </span>
                  </Link>
                ))}
              </div>
            )
          })}

          {pending.map((n) => (
            <div key={n.id} className="relative border-b px-4 py-3 pl-5 last:border-b-0">
              <span className={`absolute inset-y-0 left-0 w-1 ${noticeType(n.type).bar}`} />
              <NoticeCard notice={n} />
              <Button size="sm" variant="outline" className="mt-3 h-7 gap-1" onClick={() => confirm(n.id)}>
                <Check className="h-3.5 w-3.5" /> Entendi
              </Button>
            </div>
          ))}

          {tickets.recent.length > 0 && (
            <div className="bg-muted/40 pb-2">
              <p className="px-4 pb-1 pt-3 text-xs font-semibold text-muted-foreground">Já vistos</p>
              {tickets.recent.map((a) => (
                <Link key={`${a.source}-${a.id}`} href={a.href} onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-1.5 text-sm text-muted-foreground hover:text-foreground" title={a.ticketTitle}>
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{a.title}</span>
                </Link>
              ))}
            </div>
          )}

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
