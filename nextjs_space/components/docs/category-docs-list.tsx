'use client'

import Link from 'next/link'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Topbar } from '@/components/layout/topbar'
import { FadeIn, Stagger, StaggerItem, HoverLift } from '@/components/ui/animate'
import { STATUS_LABELS, STATUS_COLORS, CATEGORIES } from '@/lib/constants'
import { Plus, FileText } from 'lucide-react'
import { SafeDate } from '@/components/safe-format'

type CatPlain = { value: string; label: string; slug: string; description: string }
type Doc = { id: number; title: string; slug: string; summary: string | null; status: string; updatedAt: string; author: { name: string } }

export function CategoryDocsList({ category, docs, canCreate }: { category: CatPlain; docs: Doc[]; canCreate: boolean }) {
  const Icon = CATEGORIES.find((c) => c.value === category.value)?.icon ?? FileText
  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-6">
        <FadeIn>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2">
                <Icon className="h-6 w-6 text-primary" /> {category.label}
              </h1>
              <p className="text-muted-foreground text-sm">{category.description}</p>
            </div>
            {canCreate && (
              <Link href={`/docs/new?category=${category.value}`}>
                <Button><Plus className="mr-2 h-4 w-4" /> Novo Documento</Button>
              </Link>
            )}
          </div>
        </FadeIn>

        {(docs?.length ?? 0) === 0 ? (
          <FadeIn>
            <div className="text-center py-16">
              <FileText className="h-12 w-12 mx-auto text-muted-foreground/30 mb-4" />
              <p className="text-muted-foreground">Nenhum documento nesta categoria.</p>
            </div>
          </FadeIn>
        ) : (
          <Stagger staggerDelay={0.05}>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {docs.map((doc: Doc) => (
                <StaggerItem key={doc.id}>
                  <HoverLift>
                    <Link href={`/docs/${category.slug}/${doc.slug}`}>
                      <Card className="h-full hover:border-primary/20 transition-colors cursor-pointer">
                        <CardHeader className="pb-2">
                          <Badge className={`w-fit text-[10px] ${STATUS_COLORS[doc.status] ?? ''}`}>{STATUS_LABELS[doc.status]}</Badge>
                          <CardTitle className="text-base leading-snug mt-1">{doc.title}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          {doc.summary && <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{doc.summary}</p>}
                          <p className="text-xs text-muted-foreground">
                            {doc.author?.name} · <SafeDate date={doc.updatedAt} options={{ dateStyle: 'medium' }} />
                          </p>
                        </CardContent>
                      </Card>
                    </Link>
                  </HoverLift>
                </StaggerItem>
              ))}
            </div>
          </Stagger>
        )}
      </div>
    </div>
  )
}
