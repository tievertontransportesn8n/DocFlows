'use client'

import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Topbar } from '@/components/layout/topbar'
import { getCategoryByValue, CATEGORIES } from '@/lib/constants'
import { ChevronRight } from 'lucide-react'
import { SafeDate } from '@/components/safe-format'

type CatCount = { value: string; label: string; slug: string; description: string; count: number }
type Doc = { id: number; title: string; slug: string; category: string; summary: string | null; status: string; updatedAt: string; author: { name: string } }

export function HomeContent({ user, recentDocs, categoryCounts }: { user: any; recentDocs: Doc[]; categoryCounts: CatCount[] }) {
  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-4xl space-y-8 p-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Olá, {user?.name?.split(' ')?.[0] ?? 'usuário'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Documentação técnica e operacional.</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Categorias</h2>
          <Card>
            <CardContent className="divide-y p-0">
              {categoryCounts.map((cat) => (
                <Link
                  key={cat.value}
                  href={`/docs/${cat.slug}`}
                  className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/50"
                >
                  <span className="flex-1 truncate">{cat.label}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{cat.count}</span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>

        {(recentDocs?.length ?? 0) > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Atualizados recentemente</h2>
            <Card>
              <CardContent className="divide-y p-0">
                {recentDocs.map((doc) => {
                  const cat = getCategoryByValue(doc.category)
                  return (
                    <Link
                      key={doc.id}
                      href={`/docs/${cat?.slug ?? 'projetos'}/${doc.slug}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{doc.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {cat?.label} · {doc.author?.name} · <SafeDate date={doc.updatedAt} options={{ dateStyle: 'short' }} />
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </Link>
                  )
                })}
              </CardContent>
            </Card>
          </section>
        )}
      </div>
    </div>
  )
}
