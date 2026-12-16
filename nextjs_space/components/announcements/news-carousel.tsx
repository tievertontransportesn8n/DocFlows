'use client'

import { useEffect, useState } from 'react'
import useEmblaCarousel from 'embla-carousel-react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import { FramedImage } from '@/components/announcements/framed-image'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Announcement } from '@/lib/announcements'
import { cn } from '@/lib/utils'

/** Carrossel de imagens do topo da página de novidades. */
export function NewsCarousel({ items }: { items: Announcement[] }) {
  const [emblaRef, embla] = useEmblaCarousel({ loop: true })
  const [selected, setSelected] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true)
  }, [])

  useEffect(() => {
    if (!embla) return
    const onSelect = () => setSelected(embla.selectedScrollSnap())
    onSelect()
    embla.on('select', onSelect).on('reInit', onSelect)
    return () => { embla.off('select', onSelect).off('reInit', onSelect) }
  }, [embla])

  const many = items.length > 1
  const running = many && !paused && !hovering && !focused
  const seconds = items[selected]?.displaySeconds ?? 10

  useEffect(() => {
    if (!embla || !running) return
    const timer = setInterval(() => { if (!document.hidden) embla.scrollNext() }, seconds * 1000)
    return () => clearInterval(timer)
  }, [embla, running, seconds, selected])

  const arrow = 'absolute top-1/2 h-10 w-10 -translate-y-1/2 rounded-full bg-background/80 hover:bg-background'

  return (
    <Card
      role="region"
      aria-roledescription="carrossel"
      aria-label="Destaques"
      className="overflow-hidden"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') embla?.scrollPrev()
        if (e.key === 'ArrowRight') embla?.scrollNext()
      }}
    >
      <div className="relative">
        <div ref={emblaRef} className="overflow-hidden">
          <div className="flex">
            {items.map((item, i) => (
              <div
                key={item.id}
                role="group"
                aria-roledescription="imagem"
                aria-label={`${i + 1} de ${items.length}`}
                aria-hidden={i !== selected}
                className="min-w-0 flex-[0_0_100%]"
              >
                {item.imageId && <FramedImage imageId={item.imageId} alt={item.title} className="aspect-video max-h-[min(460px,50vh)] sm:aspect-[21/9]" />}
              </div>
            ))}
          </div>
        </div>

        {many && (
          <>
            <Button variant="outline" size="icon" aria-label="Imagem anterior" onClick={() => embla?.scrollPrev()} className={cn(arrow, 'left-3')}>
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <Button variant="outline" size="icon" aria-label="Próxima imagem" onClick={() => embla?.scrollNext()} className={cn(arrow, 'right-3')}>
              <ChevronRight className="h-5 w-5" />
            </Button>
          </>
        )}
      </div>

      {/* Fora da imagem, para não cobrir o conteúdo dela. */}
      {many && (
        <div className="flex flex-wrap items-center justify-center border-t px-2 py-1">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Ir para a imagem ${i + 1}`}
              aria-current={i === selected}
              onClick={() => embla?.scrollTo(i)}
              className="group p-1.5"
            >
              <span className={cn('block h-2 rounded-full transition-all', i === selected ? 'w-6 bg-primary' : 'w-2 bg-foreground/30 group-hover:bg-foreground/60')} />
            </button>
          ))}
          <Button variant="ghost" size="icon" aria-label={paused ? 'Retomar passagem automática' : 'Pausar passagem automática'}
            onClick={() => setPaused((v) => !v)} className="h-8 w-8">
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </Button>
        </div>
      )}
    </Card>
  )
}
