'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { foldText } from '@/lib/doc-search'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Topbar } from '@/components/layout/topbar'
import { FadeIn } from '@/components/ui/animate'
import { STATUS_LABELS, STATUS_COLORS, VISIBILITY_LABELS, getCategoryByValue } from '@/lib/constants'
import { Pencil, History, ChevronRight } from 'lucide-react'
import { MarkdownRenderer } from '@/components/editor/markdown-renderer'
import { SafeDate } from '@/components/safe-format'

type Doc = {
  id: number; title: string; slug: string; content: string; summary: string | null
  category: string; status: string; visibility: string; currentVersion: number
  createdAt: string; updatedAt: string; publishedAt: string | null
  author: { id: number; name: string }; sector: { name: string } | null; coordination: { name: string } | null
}

export function DocumentViewer({ doc, categorySlug, canEdit }: { doc: Doc; categorySlug: string; canEdit: boolean }) {
  const [headings, setHeadings] = useState<{ id: string; text: string; level: number }[]>([])
  const [activeId, setActiveId] = useState('')
  const contentRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!contentRef.current) return
    const els = contentRef.current.querySelectorAll('h2, h3')
    const items = Array.from(els).map((el: any, i: number) => {
      const id = el.id || `heading-${i}`
      if (!el.id) el.id = id
      return { id, text: el.textContent ?? '', level: el.tagName === 'H2' ? 2 : 3 }
    })
    setHeadings(items)
  }, [doc?.content])

  // Vindo da busca do menu (?secao=…): rola até o subtítulo e o destaca por um instante
  const section = useSearchParams().get('secao')
  useEffect(() => {
    if (!section || !contentRef.current) return
    const want = foldText(section)
    const el = Array.from(contentRef.current.querySelectorAll<HTMLElement>('h1, h2, h3'))
      .find((h) => foldText(h.textContent ?? '') === want)
    if (!el) return
    el.classList.add('search-hit')
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const t = setTimeout(() => el.classList.remove('search-hit'), 2500)
    return () => clearTimeout(t)
  }, [section, doc?.content])

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) setActiveId(entry.target.id)
      }
    }, { rootMargin: '-80px 0px -60% 0px' })
    headings.forEach(h => {
      const el = document.getElementById(h.id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [headings])

  const catInfo = getCategoryByValue(doc?.category ?? '')

  return (
    <div>
      <Topbar title={doc?.title} docMeta={{ updatedBy: doc?.author?.name, updatedAt: doc?.updatedAt }} />
      <div className="flex max-w-[1200px] mx-auto">
        {/* Main content */}
        <div className="flex-1 p-6 min-w-0">
          <FadeIn>
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <Badge variant="secondary">{catInfo?.label}</Badge>
                <Badge className={STATUS_COLORS[doc?.status ?? ''] ?? ''}>{STATUS_LABELS[doc?.status ?? '']}</Badge>
                <Badge variant="outline">{VISIBILITY_LABELS[doc?.visibility ?? ''] ?? doc?.visibility}</Badge>
                <Badge variant="outline" className="text-[10px]">v{doc?.currentVersion}</Badge>
              </div>
              <h1 className="font-display text-3xl font-bold tracking-tight mb-2">{doc?.title}</h1>
              {doc?.summary && <p className="text-lg text-muted-foreground">{doc.summary}</p>}
              <div className="flex items-center gap-4 mt-4 text-sm text-muted-foreground">
                <span>Por {doc?.author?.name}</span>
                <span>·</span>
                <span><SafeDate date={doc?.updatedAt ?? ''} options={{ dateStyle: 'long' }} /></span>
              </div>
              <div className="flex gap-2 mt-4">
                {canEdit && (
                  <Link href={`/docs/${categorySlug}/${doc?.slug}/edit`}>
                    <Button variant="outline" size="sm"><Pencil className="mr-2 h-3.5 w-3.5" /> Editar</Button>
                  </Link>
                )}
                <Link href={`/docs/${categorySlug}/${doc?.slug}/history`}>
                  <Button variant="ghost" size="sm"><History className="mr-2 h-3.5 w-3.5" /> Histórico</Button>
                </Link>
              </div>
            </div>

            <div ref={contentRef} className="prose-docflows">
              <MarkdownRenderer content={doc?.content ?? ''} />
            </div>
          </FadeIn>
        </div>

        {/* Table of Contents */}
        {headings.length > 0 && (
          <aside className="hidden xl:block w-56 shrink-0 sticky top-16 self-start p-4 max-h-[calc(100vh-4rem)] overflow-y-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Nesta página</p>
            <nav className="space-y-1">
              {headings.map((h) => (
                <a
                  key={h.id}
                  href={`#${h.id}`}
                  className={`block text-sm py-0.5 transition-colors hover:text-foreground ${
                    h.level === 3 ? 'pl-4' : ''
                  } ${activeId === h.id ? 'text-primary font-medium' : 'text-muted-foreground'}`}
                >
                  {h.text}
                </a>
              ))}
            </nav>
          </aside>
        )}
      </div>
    </div>
  )
}
