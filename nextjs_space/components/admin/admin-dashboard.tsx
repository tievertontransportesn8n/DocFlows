'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Topbar } from '@/components/layout/topbar'
import { FadeIn, Stagger, StaggerItem, HoverLift } from '@/components/ui/animate'
import { Users, FileText, Building2, Shield, ArrowRight } from 'lucide-react'
import { CATEGORIES, getCategoryByValue } from '@/lib/constants'
import Link from 'next/link'

type Stats = {
  totalUsers: number; activeUsers: number; totalDocs: number; publishedDocs: number
  countsByCategory: { category: string; _count: number }[]
  countsByStatus: { status: string; _count: number }[]
}

export function AdminDashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    fetch('/api/admin/stats').then(r => r.json()).then(d => setStats(d)).catch(() => {})
  }, [])

  const kpis = [
    { label: 'Total de Usuários', value: stats?.totalUsers ?? 0, icon: Users, color: 'text-blue-500' },
    { label: 'Usuários Ativos', value: stats?.activeUsers ?? 0, icon: Users, color: 'text-green-500' },
    { label: 'Documentos', value: stats?.totalDocs ?? 0, icon: FileText, color: 'text-purple-500' },
    { label: 'Publicados', value: stats?.publishedDocs ?? 0, icon: FileText, color: 'text-emerald-500' },
  ]

  return (
    <div>
      <Topbar />
      <div className="p-6 max-w-[1200px] mx-auto space-y-8">
        <FadeIn>
          <h1 className="font-display text-2xl font-bold tracking-tight">Painel Administrativo</h1>
          <p className="text-muted-foreground">Visão geral do sistema e atalhos de gestão.</p>
        </FadeIn>

        <Stagger staggerDelay={0.08}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map((kpi) => (
              <StaggerItem key={kpi.label}>
                <Card>
                  <CardContent className="p-5">
                    <div className="flex items-center gap-3">
                      <kpi.icon className={`h-8 w-8 ${kpi.color}`} />
                      <div>
                        <p className="text-2xl font-display font-bold">{kpi.value}</p>
                        <p className="text-sm text-muted-foreground">{kpi.label}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </StaggerItem>
            ))}
          </div>
        </Stagger>

        {/* Docs by category */}
        <FadeIn>
          <Card>
            <CardHeader><CardTitle className="text-lg">Documentos por Categoria</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {CATEGORIES.map((cat) => {
                  const count = stats?.countsByCategory?.find((c: any) => c.category === cat.value)?._count ?? 0
                  const Icon = cat.icon
                  return (
                    <div key={cat.value} className="flex items-center gap-3 rounded-lg bg-muted/50 p-3">
                      <Icon className="h-5 w-5 text-primary" />
                      <div><p className="text-sm font-medium">{cat.label}</p><p className="text-lg font-bold">{count}</p></div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </FadeIn>

        {/* Quick links */}
        <FadeIn>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { href: '/admin/usuarios', icon: Users, label: 'Gerenciar Usuários' },
              { href: '/admin/perfis', icon: Shield, label: 'Perfis e Permissões' },
              { href: '/admin/setores', icon: Building2, label: 'Gerenciar Setores' },
              { href: '/admin/coordenacoes', icon: Building2, label: 'Coordenações' },
            ].map((item) => (
              <HoverLift key={item.href}>
                <Link href={item.href}>
                  <Card className="cursor-pointer hover:border-primary/30 transition-colors">
                    <CardContent className="p-4 flex items-center gap-3">
                      <item.icon className="h-5 w-5 text-primary" />
                      <span className="text-sm font-medium flex-1">{item.label}</span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </CardContent>
                  </Card>
                </Link>
              </HoverLift>
            ))}
          </div>
        </FadeIn>
      </div>
    </div>
  )
}
