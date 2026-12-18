'use client'

import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbSeparator, BreadcrumbPage } from '@/components/ui/breadcrumb'
import { CATEGORIES } from '@/lib/constants'

export function Topbar({ title, section, docMeta }: { title?: string; section?: string; docMeta?: { updatedBy?: string; updatedAt?: string } }) {
  const pathname = usePathname() ?? ''
  const segments = pathname.split('/').filter(Boolean)

  const crumbs: { label: string; href?: string }[] = []
  if (segments[0] === 'docs') {
    crumbs.push({ label: 'Documentação' })
    if (segments[1]) {
      const cat = CATEGORIES.find((c) => c.slug === segments[1])
      crumbs.push({ label: cat?.label ?? segments[1], href: `/docs/${segments[1]}` })
    }
    if (segments[2] && title) {
      crumbs.push({ label: title })
    }
  } else if (segments[0] === 'organograma') {
    crumbs.push({ label: 'Organograma' })
  } else if (segments[0] === 'chamados') {
    crumbs.push({ label: 'Chamados', href: '/chamados' })
    if (segments[1]) crumbs.push({ label: segments[1] === 'novo' ? 'Abrir chamado' : `#${segments[1]}` })
  } else if (segments[0] === 'relatorios') {
    crumbs.push({ label: 'Relatórios', href: '/relatorios' })
    if (segments[1] && segments[2] && section) crumbs.push({ label: section, href: `/relatorios/${segments[1]}` })
    if (segments[1] && title) crumbs.push({ label: title })
  } else if (segments[0] === 'admin') {
    crumbs.push({ label: 'Administração', href: '/admin' })
    const adminLabels: Record<string, string> = {
      usuarios: 'Usuários',
      setores: 'Setores',
      coordenacoes: 'Coordenações',
      perfis: 'Perfis e Permissões',
      chamados: 'Configurar chamados',
      relatorios: 'Cadastrar Relatórios',
      novidades: 'Cadastrar Novidades',
      logs: 'Logs do sistema',
    }
    if (segments[1] && adminLabels[segments[1]]) {
      crumbs.push({ label: adminLabels[segments[1]] })
    }
  }

  return (
    <div className="flex items-center justify-between border-b px-6 py-3 bg-background/80 backdrop-blur-sm sticky top-0 z-30">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild><Link href="/">Novidades</Link></BreadcrumbLink>
          </BreadcrumbItem>
          {crumbs.map((c, i) => (
            <span key={i} className="contents">
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                {c.href ? (
                  <BreadcrumbLink asChild><Link href={c.href}>{c.label}</Link></BreadcrumbLink>
                ) : (
                  <BreadcrumbPage>{c.label}</BreadcrumbPage>
                )}
              </BreadcrumbItem>
            </span>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      {docMeta?.updatedBy && (
        <p className="text-xs text-muted-foreground hidden sm:block">
          Atualizado por <span className="font-medium">{docMeta.updatedBy}</span>
        </p>
      )}
    </div>
  )
}
