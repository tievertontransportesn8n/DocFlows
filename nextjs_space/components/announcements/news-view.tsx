'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { FramedImage } from '@/components/announcements/framed-image'
import { NewsCarousel } from '@/components/announcements/news-carousel'
import { RichContent } from '@/components/announcements/rich-content'
import { Topbar } from '@/components/layout/topbar'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Card } from '@/components/ui/card'
import { Announcement, isInternalLink } from '@/lib/announcements'
import { cn } from '@/lib/utils'

const REFRESH_MS = 60_000

/** Boas-vindas com data e hora: no topo da página ou, sem novidades, no centro dela. */
function Welcome({ userName, empty }: { userName: string; empty: boolean }) {
  // Relógio só no navegador: no servidor a hora seria outra.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [])

  return (
    <header className={cn(
      'flex flex-col items-center text-center',
      empty ? 'min-h-[calc(100vh-8rem)] justify-center' : 'gap-x-6 gap-y-2 sm:flex-row sm:justify-between sm:text-left',
    )}>
      <div className="min-w-0">
        <h1 className={cn('font-display font-semibold tracking-tight [overflow-wrap:anywhere]', empty ? 'text-3xl sm:text-4xl' : 'text-2xl sm:text-3xl')}>
          Bem-vindo{userName ? `, ${userName}` : ''}
        </h1>
        <p className={cn('text-muted-foreground first-letter:uppercase', empty ? 'mt-3 min-h-7 text-lg' : 'mt-1 min-h-6')}>
          {now?.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </div>
      <p className={cn('shrink-0 font-display font-medium tabular-nums', empty ? 'mt-1 min-h-10 text-3xl' : 'min-h-9 text-2xl sm:text-3xl')}>
        {now?.toLocaleTimeString('pt-BR')}
      </p>
      {empty && <p className="mt-8 text-muted-foreground">Não há novidades para exibir no momento.</p>}
    </header>
  )
}

/** Painel com título; lado a lado, os painéis ficam com a mesma largura e altura. */
function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col overflow-hidden">
      <h2 className="border-b px-5 py-4 font-display text-lg font-semibold">{title}</h2>
      {children}
    </Card>
  )
}

function NewsCard({ item }: { item: Announcement }) {
  const href = item.linkUrl ?? '/'
  const internal = isInternalLink(href)
  const Arrow = internal ? ArrowRight : ArrowUpRight
  return (
    <Link
      href={href}
      {...(!internal && { target: '_blank', rel: 'noopener noreferrer' })}
      className="group flex min-w-0 flex-[1_1_15rem] flex-col overflow-hidden rounded-lg border bg-background transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {item.imageId && <FramedImage imageId={item.imageId} alt="" className="h-44" />}
      <div className="flex flex-1 items-start gap-3 p-4">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-3 font-display font-semibold leading-snug [overflow-wrap:anywhere]">{item.title}</h3>
          {item.content && <p className="mt-1.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">{item.content}</p>}
        </div>
        <Arrow className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  )
}

export function NewsView({ userName, initial }: { userName: string; initial: Announcement[] }) {
  const [items, setItems] = useState(initial)

  // Novidades programadas entram (e as vencidas saem) sem recarregar a página.
  const refresh = useCallback(async () => {
    const res = await fetch('/api/announcements').catch(() => null)
    if (!res?.ok) return
    const next: Announcement[] = await res.json()
    setItems((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [])

  useEffect(() => {
    const onFocus = () => { void refresh() }
    const timer = setInterval(onFocus, REFRESH_MS)
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [refresh])

  const banners = items.filter((i) => i.kind === 'BANNER')
  const cards = items.filter((i) => i.kind === 'CARD')
  const texts = items.filter((i) => i.kind === 'LISTA')

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1600px] space-y-6 p-4 sm:p-6">
        <Welcome userName={userName} empty={items.length === 0} />

        {banners.length > 0 && <NewsCarousel items={banners} />}

        {/* As colunas dependem do espaço livre, não da tela: a barra lateral pode estar aberta ou recolhida. */}
        {(cards.length > 0 || texts.length > 0) && (
          <div className="grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))]">
            {texts.length > 0 && (
              <Panel title="Últimas novidades">
                <Accordion type="multiple">
                  {texts.map((item) => (
                    <AccordionItem key={item.id} value={String(item.id)} className="px-5">
                      <AccordionTrigger className="gap-4 text-left [overflow-wrap:anywhere]">{item.title}</AccordionTrigger>
                      <AccordionContent><RichContent html={item.content} /></AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </Panel>
            )}
            {cards.length > 0 && (
              <Panel title="Notícias">
                {/* Os cards crescem para ocupar a linha inteira, inclusive a última. */}
                <div className="flex flex-wrap gap-4 p-5">
                  {cards.map((item) => <NewsCard key={item.id} item={item} />)}
                </div>
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
