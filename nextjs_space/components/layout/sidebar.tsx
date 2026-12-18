'use client'

import { useState, useEffect } from 'react'
import { useSession } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { cn } from '@/lib/utils'
import { canUseModule, docModule } from '@/lib/modules'
import { CATEGORIES } from '@/lib/constants'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { UserMenu } from '@/components/layout/user-menu'
import { CommandPalette } from '@/components/layout/command-palette'
import { ThemeToggle } from '@/components/theme-toggle'
import { useReminders } from '@/components/reminders/reminders-provider'
import { useNotices } from '@/components/notices/notices-provider'
import { NoticeBell } from '@/components/notices/notice-bell'
import {
  PanelLeftClose, PanelLeftOpen, Search, Menu,
  Users, Building2, Database,
  LayoutDashboard, Network, Bell, Wrench, ChevronDown, KanbanSquare, History, Bot, Newspaper, Megaphone, LifeBuoy, FileBarChart, Folder, Banknote
} from 'lucide-react'

type DocCounts = Record<string, number>

export function Sidebar({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession()
  const pathname = usePathname()
  const user = session?.user as any
  const isAdmin = user?.role === 'ADMIN'
  const { activeCount: activeReminders } = useReminders()
  const { canSend: canSendNotices } = useNotices()

  const [collapsed, setCollapsed] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(true)
  const tools = [
    { href: '/lembretes', icon: Bell, label: 'Lembretes', badge: activeReminders, module: 'LEMBRETES' },
    { href: '/kanban', icon: KanbanSquare, label: 'Kanban', badge: 0, module: 'KANBAN' },
    { href: 'http://192.168.1.119:3000', icon: Bot, label: 'EVA IA', badge: 0, module: 'EVA_IA' },
    // Administradores, gestores e coordenadores enviam avisos
    ...(canSendNotices ? [{ href: '/avisos', icon: Megaphone, label: 'Avisos', badge: 0, module: 'AVISOS' }] : []),
  ].filter((t) => canUseModule(user, t.module))
  const [pendingTickets, setPendingTickets] = useState(0)
  const canUseTickets = canUseModule(user, 'CHAMADOS')
  const [pendingPayments, setPendingPayments] = useState(0)
  const canUsePayments = canUseModule(user, 'PAGAMENTOS')
  const company = [
    { href: '/chamados', icon: LifeBuoy, label: 'Chamados', badge: pendingTickets, module: 'CHAMADOS' },
    { href: '/pagamentos', icon: Banknote, label: 'Pagamentos', badge: pendingPayments, module: 'PAGAMENTOS' },
    { href: '/organograma', icon: Network, label: 'Organograma', badge: 0, module: 'ORGANOGRAMA' },
  ].filter((i) => canUseModule(user, i.module))
  const categories = CATEGORIES.filter((c) => canUseModule(user, docModule(c.value)))
  const onTool = tools.some((t) => pathname?.startsWith(t.href))
  // Submenus de Relatórios: os setores que a pessoa pode ver
  const [reportSectors, setReportSectors] = useState<{ name: string; slug: string }[]>([])
  const [reportsOpen, setReportsOpen] = useState(false)
  const canUseReports = canUseModule(user, 'RELATORIOS')
  const onReports = !!pathname?.startsWith('/relatorios')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [cmdOpen, setCmdOpen] = useState(false)
  const [counts, setCounts] = useState<DocCounts>({})

  useEffect(() => {
    const saved = localStorage?.getItem('sidebar-collapsed')
    if (saved === 'true') setCollapsed(true)
  }, [])

  useEffect(() => {
    if (localStorage?.getItem('sidebar-tools-open') === 'false') setToolsOpen(false)
  }, [])

  useEffect(() => {
    localStorage?.setItem('sidebar-tools-open', String(toolsOpen))
  }, [toolsOpen])

  useEffect(() => {
    if (onTool) setToolsOpen(true)
  }, [onTool])

  useEffect(() => {
    localStorage?.setItem('sidebar-collapsed', String(collapsed))
  }, [collapsed])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  useEffect(() => {
    fetch('/api/documents/counts')
      .then((r) => r.ok ? r.json() : {})
      .then((d: any) => setCounts(d ?? {}))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (onReports) setReportsOpen(true)
  }, [onReports])

  useEffect(() => {
    if (!canUseReports) return
    fetch('/api/reports')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setReportSectors(d.sectors) })
      .catch(() => {})
  }, [canUseReports, pathname])

  useEffect(() => {
    if (!canUseTickets) return
    const load = () => fetch('/api/tickets/counts')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setPendingTickets(d.pending) })
      .catch(() => {})
    load()
    const timer = setInterval(load, 60_000)
    return () => clearInterval(timer)
  }, [canUseTickets, pathname])

  useEffect(() => {
    if (!canUsePayments) return
    const load = () => fetch('/api/payments/counts')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d) setPendingPayments(d.pending) })
      .catch(() => {})
    load()
    const timer = setInterval(load, 60_000)
    return () => clearInterval(timer)
  }, [canUsePayments, pathname])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setCmdOpen(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const sidebarContent = (
    <div className="app-sidebar flex h-full flex-col" style={{ backgroundColor: 'hsl(var(--sidebar-bg))' }}>
      {/* Logo: volta para a página inicial (Novidades) */}
      <Link href="/" aria-label="DocFlows: ir para Novidades" title="Ir para Novidades"
        className={cn('flex items-center gap-3 rounded-lg px-4 py-5 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary', collapsed && 'justify-center px-2')}>
        <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-black ring-1 ring-sidebar-ink/10">
          <Image src="/rodoeverton-icon.png" alt="Rodoeverton Transportes" fill className="object-contain p-0.5" sizes="36px" priority />
        </div>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <span className="block font-display font-semibold text-lg" style={{ color: 'hsl(var(--sidebar-fg))' }}>DocFlows</span>
            <span className="block text-[10px] uppercase tracking-[0.18em]" style={{ color: 'hsl(var(--sidebar-accent))' }}>Rodoeverton</span>
          </div>
        )}
      </Link>

      {/* Quick actions */}
      <div className={cn('px-3 mb-2', collapsed && 'px-2')}>
        <button
          className={cn(
            'flex w-full items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors hover:bg-sidebar-ink/10',
            collapsed && 'justify-center px-2'
          )}
          style={{ color: 'hsl(var(--sidebar-fg))', borderColor: 'hsl(var(--sidebar-fg) / 0.15)' }}
          onClick={() => setCmdOpen(true)}
        >
          <Search className="h-4 w-4 shrink-0" />
          {!collapsed && <><span className="flex-1 text-left">Buscar...</span><kbd className="ml-auto text-[10px] opacity-60 font-mono">⌘K</kbd></>}
        </button>
      </div>

      <ScrollArea className="flex-1 px-3">

        {/* Novidades (página inicial) */}
        <nav className="mb-3">
          {collapsed ? (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/"
                    aria-label="Novidades"
                    className={cn(
                      'flex items-center justify-center rounded-md p-2 transition-colors',
                      pathname === '/' ? 'bg-primary/20 text-sidebar-ink' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                    )}
                  >
                    <Newspaper className="h-5 w-5" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">Novidades</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <Link
              href="/"
              className={cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                pathname === '/' ? 'bg-primary/20 text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
              )}
            >
              <Newspaper className="h-4 w-4 shrink-0" />
              <span className="flex-1 truncate">Novidades</span>
            </Link>
          )}
        </nav>

        {/* Empresa */}
        {company.length > 0 && <div className={cn('mb-1', collapsed && 'px-0')}>
          {!collapsed && <p className="px-2 mb-2 text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'hsl(var(--sidebar-fg) / var(--sidebar-muted))' }}>Empresa</p>}
          <nav className="space-y-0.5">
            {company.map((item) => {
              const active = pathname?.startsWith(item.href)
              return collapsed ? (
                <TooltipProvider key={item.href} delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href={item.href}
                        className={cn(
                          'relative flex items-center justify-center rounded-md p-2 transition-colors',
                          active ? 'bg-primary/20 text-sidebar-ink' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                        )}
                      >
                        <item.icon className="h-5 w-5" />
                        {item.badge > 0 && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-primary" />}
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right">{item.label}{item.badge > 0 ? ` (${item.badge})` : ''}</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    active ? 'bg-primary/20 text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge > 0 && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">{item.badge}</span>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>}

        {/* Relatórios */}
        {canUseReports && reportSectors.length > 0 && <div className="mb-1">
          {collapsed ? (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    href="/relatorios"
                    aria-label="Relatórios"
                    className={cn(
                      'flex items-center justify-center rounded-md p-2 transition-colors',
                      onReports ? 'bg-primary/20 text-sidebar-ink' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                    )}
                  >
                    <FileBarChart className="h-5 w-5" />
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right">Relatórios</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          ) : (
            <>
              <button
                type="button"
                aria-expanded={reportsOpen}
                onClick={() => setReportsOpen((v) => !v)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  onReports ? 'text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                )}
              >
                <FileBarChart className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate text-left">Relatórios</span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', !reportsOpen && '-rotate-90')} />
              </button>
              {reportsOpen && (
                <nav className="ml-5 mt-0.5 space-y-0.5 border-l border-sidebar-ink/10 pl-2">
                  {reportSectors.map((s) => {
                    const href = `/relatorios/${s.slug}`
                    return (
                      <Link
                        key={s.slug}
                        href={href}
                        className={cn(
                          'flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors',
                          pathname === href ? 'bg-primary/20 text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                        )}
                      >
                        <Folder className="h-4 w-4 shrink-0" />
                        <span className="flex-1 truncate">{s.name}</span>
                      </Link>
                    )
                  })}
                </nav>
              )}
            </>
          )}
        </div>}

        {/* Ferramentas do Usuário */}
        {tools.length > 0 && <div className="mb-1">
          {collapsed ? (
            <nav className="space-y-0.5">
              {tools.map((item) => {
                const active = pathname?.startsWith(item.href)
                return (
                  <TooltipProvider key={item.href} delayDuration={0}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href={item.href}
                          {...(item.href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
                          className={cn(
                            'relative flex items-center justify-center rounded-md p-2 transition-colors',
                            active ? 'bg-primary/20 text-sidebar-ink' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                          )}
                        >
                          <item.icon className="h-5 w-5" />
                          {item.badge > 0 && <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-primary" />}
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent side="right">Ferramentas · {item.label}{item.badge > 0 ? ` (${item.badge})` : ''}</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )
              })}
            </nav>
          ) : (
            <>
              <button
                type="button"
                aria-expanded={toolsOpen}
                onClick={() => setToolsOpen((v) => !v)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  onTool ? 'text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                )}
              >
                <Wrench className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate text-left">Ferramentas do Usuário</span>
                {!toolsOpen && activeReminders > 0 && (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">{activeReminders}</span>
                )}
                <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', !toolsOpen && '-rotate-90')} />
              </button>
              {toolsOpen && (
                <nav className="ml-5 mt-0.5 space-y-0.5 border-l border-sidebar-ink/10 pl-2">
                  {tools.map((item) => {
                    const active = pathname?.startsWith(item.href)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        {...(item.href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
                        className={cn(
                          'flex items-center gap-3 rounded-md px-3 py-1.5 text-sm transition-colors',
                          active ? 'bg-primary/20 text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                        )}
                      >
                        <item.icon className="h-4 w-4 shrink-0" />
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.badge > 0 && (
                          <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">{item.badge}</span>
                        )}
                      </Link>
                    )
                  })}
                </nav>
              )}
            </>
          )}
        </div>}

        {/* Categories */}
        {categories.length > 0 && <div className={cn('mb-1', collapsed && 'px-0')}>
          {!collapsed && <p className="px-2 mb-2 text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'hsl(var(--sidebar-fg) / var(--sidebar-muted))' }}>Documentação</p>}
          <nav className="space-y-0.5">
            {categories.map((cat) => {
              const Icon = cat.icon
              const href = `/docs/${cat.slug}`
              const active = pathname?.startsWith(href)
              const count = counts?.[cat.value] ?? 0
              return collapsed ? (
                <TooltipProvider key={cat.value} delayDuration={0}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Link
                        href={href}
                        className={cn(
                          'flex items-center justify-center rounded-md p-2 transition-colors',
                          active ? 'bg-primary/20 text-sidebar-ink' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                        )}
                      >
                        <Icon className="h-5 w-5" />
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right">{cat.label} ({count})</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <Link
                  key={cat.value}
                  href={href}
                  className={cn(
                    'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    active ? 'bg-primary/20 text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="flex-1 truncate">{cat.label}</span>
                  {count > 0 && (
                    <span className="rounded-full bg-sidebar-ink/10 px-2 py-0.5 text-[11px] font-mono">{count}</span>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>}

        {/* Admin section */}
        {isAdmin && (
          <>
            <Separator className="my-3 bg-sidebar-ink/10" />
            {!collapsed && <p className="px-2 mb-2 text-[11px] uppercase tracking-wider font-semibold" style={{ color: 'hsl(var(--sidebar-fg) / var(--sidebar-muted))' }}>Administração</p>}
            <nav className="space-y-0.5">
              {[
                { href: '/admin', icon: LayoutDashboard, label: 'Painel' },
                { href: '/admin/integracao', icon: Database, label: 'Integração' },
                { href: '/admin/chamados', icon: LifeBuoy, label: 'Configurar chamados' },
                { href: '/admin/pagamentos', icon: Banknote, label: 'Atendentes de pagamentos' },
                { href: '/admin/usuarios', icon: Users, label: 'Usuários' },
                { href: '/admin/setores', icon: Building2, label: 'Setores' },
                { href: '/admin/relatorios', icon: FileBarChart, label: 'Cadastrar Relatórios' },
                { href: '/admin/novidades', icon: Megaphone, label: 'Cadastrar Novidades' },
                { href: '/admin/logs', icon: History, label: 'Logs do sistema' },
              ].map((item) => {
                const active = pathname === item.href
                return collapsed ? (
                  <TooltipProvider key={item.href} delayDuration={0}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Link
                          href={item.href}
                          className={cn(
                            'flex items-center justify-center rounded-md p-2 transition-colors',
                            active ? 'bg-primary/20 text-sidebar-ink' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                          )}
                        >
                          <item.icon className="h-5 w-5" />
                        </Link>
                      </TooltipTrigger>
                      <TooltipContent side="right">{item.label}</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                      active ? 'bg-primary/20 text-sidebar-ink font-medium' : 'text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10'
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </nav>
          </>
        )}
      </ScrollArea>

      {/* Theme toggle & collapse */}
      <div className={cn('px-3 py-2 flex items-center', collapsed ? 'justify-center' : 'justify-between')}>
        <ThemeToggle />
        <Button
          variant="ghost"
          size="icon"
          className="hidden lg:flex text-sidebar-ink/60 hover:text-sidebar-ink hover:bg-sidebar-ink/10 h-8 w-8"
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </Button>
      </div>

      {/* User card */}
      <div className={cn('border-t border-sidebar-ink/10 px-3 py-3', collapsed && 'px-2')}>
        <UserMenu collapsed={collapsed} />
      </div>
    </div>
  )

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop sidebar */}
      <aside style={{ boxShadow: 'var(--sidebar-shadow)' }} className={cn(
        'relative z-10 hidden lg:flex flex-col shrink-0 transition-all duration-300 border-r border-sidebar-ink/5',
        collapsed ? 'w-16' : 'w-[260px]'
      )}>
        {sidebarContent}
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center gap-2 px-4 py-3 bg-background border-b">
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon"><Menu className="h-5 w-5" /></Button>
          </SheetTrigger>
          <Link href="/" className="font-display font-semibold" title="Ir para Novidades">DocFlows</Link>
          <div className="ml-auto"><NoticeBell /></div>
        </div>
        <SheetContent side="left" className="w-[280px] p-0">
          {sidebarContent}
        </SheetContent>
      </Sheet>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior: Central de avisos */}
        <div className="hidden h-12 shrink-0 items-center justify-end border-b px-4 lg:flex">
          <NoticeBell />
        </div>
        <main className="flex-1 overflow-auto lg:pt-0 pt-14">
          {children}
        </main>
      </div>

      <CommandPalette open={cmdOpen} onOpenChange={setCmdOpen} />
    </div>
  )
}
