/**
 * Busca do menu lateral (servidor). Procura em tudo que a pessoa pode abrir:
 * telas, documentos (títulos, resumos e seções), chamados, pagamentos e relatórios.
 * Cada grupo usa a mesma regra de acesso da tela correspondente.
 */
import { prisma } from '@/lib/db'
import { CATEGORIES } from '@/lib/constants'
import { canUseModule, docModule } from '@/lib/modules'
import { visibleDocsWhere, type SessionUser } from '@/lib/permissions'
import { visibleTickets } from '@/lib/ticket-service'
import { visiblePayments } from '@/lib/payment-service'
import { visibleReports } from '@/lib/reports'
import { statusInfo } from '@/lib/tickets'
import { paymentStatusInfo, formatAmount } from '@/lib/payments'
import { foldText, matchDoc } from '@/lib/doc-search'

export type SearchHit = {
  /** Tipo do resultado; define o ícone e o grupo na tela. */
  type: 'tela' | 'documento' | 'secao' | 'chamado' | 'pagamento' | 'relatorio'
  title: string
  subtitle: string
  href: string
}

export type SearchGroups = Record<'telas' | 'documentos' | 'secoes' | 'chamados' | 'pagamentos' | 'relatorios', SearchHit[]>

type Screen = { href: string; title: string; group: string; keywords?: string; module?: string; admin?: boolean; notices?: boolean; external?: boolean }

/** Telas do sistema. keywords: subtítulos e outros nomes pelos quais a tela é procurada. */
const SCREENS: Screen[] = [
  { href: '/', title: 'Novidades', group: 'Início', keywords: 'inicio home pagina inicial bem-vindo carrossel' },
  { href: '/chamados', title: 'Chamados', group: 'Empresa', keywords: 'suporte ti helpdesk atendimento em aberto finalizados', module: 'CHAMADOS' },
  { href: '/chamados/novo', title: 'Abrir chamado', group: 'Chamados', keywords: 'novo chamado pedir ajuda suporte problema', module: 'CHAMADOS' },
  { href: '/pagamentos', title: 'Pagamentos', group: 'Empresa', keywords: 'pix boleto financeiro comprovante favorecido centro de custo', module: 'PAGAMENTOS' },
  { href: '/pagamentos/novo', title: 'Solicitar pagamento', group: 'Pagamentos', keywords: 'novo pagamento pix boleto financeiro', module: 'PAGAMENTOS' },
  { href: '/organograma', title: 'Organograma', group: 'Empresa', keywords: 'hierarquia equipe gestores coordenadores setores', module: 'ORGANOGRAMA' },
  { href: '/relatorios', title: 'Relatórios', group: 'Empresa', keywords: 'indicadores consultas power bi', module: 'RELATORIOS' },
  { href: '/lembretes', title: 'Lembretes', group: 'Ferramentas do Usuário', keywords: 'alarme aviso sonoro agenda', module: 'LEMBRETES' },
  { href: '/kanban', title: 'Kanban', group: 'Ferramentas do Usuário', keywords: 'quadro tarefas cartoes', module: 'KANBAN' },
  { href: 'http://192.168.1.119:3000', title: 'EVA IA', group: 'Ferramentas do Usuário', keywords: 'inteligencia artificial chat assistente', module: 'EVA_IA', external: true },
  { href: '/avisos', title: 'Avisos', group: 'Ferramentas do Usuário', keywords: 'enviar aviso comunicado mensagem', notices: true },
  ...CATEGORIES.map((c) => ({ href: `/docs/${c.slug}`, title: c.label, group: 'Documentação', keywords: 'documentos documentacao', module: docModule(c.value) })),
  { href: '/admin', title: 'Painel', group: 'Administração', keywords: 'administracao dashboard visao geral', admin: true },
  { href: '/admin/integracao', title: 'Integração', group: 'Administração', keywords: 'banco externo conexao fonte de dados hesk', admin: true },
  { href: '/admin/chamados', title: 'Configurar chamados', group: 'Administração', keywords: 'categorias assuntos chamados', admin: true },
  { href: '/admin/pagamentos', title: 'Atendentes de pagamentos', group: 'Administração', keywords: 'financeiro responsaveis pagamentos', admin: true },
  { href: '/admin/usuarios', title: 'Usuários', group: 'Administração', keywords: 'cadastro contas senha e-mail email permissoes acessos', admin: true },
  { href: '/admin/perfis', title: 'Perfis', group: 'Administração', keywords: 'papeis funcoes permissoes', admin: true },
  { href: '/admin/setores', title: 'Setores', group: 'Administração', keywords: 'departamentos areas', admin: true },
  { href: '/admin/coordenacoes', title: 'Coordenações', group: 'Administração', keywords: 'coordenadores equipes', admin: true },
  { href: '/admin/relatorios', title: 'Cadastrar Relatórios', group: 'Administração', keywords: 'novo relatorio sql', admin: true },
  { href: '/admin/novidades', title: 'Cadastrar Novidades', group: 'Administração', keywords: 'carrossel banner anuncios', admin: true },
  { href: '/admin/logs', title: 'Logs do sistema', group: 'Administração', keywords: 'auditoria historico registros', admin: true },
]

const MAX = 8

/** Texto contém a busca, ignorando acentos e maiúsculas. */
const has = (text: string | null | undefined, q: string) => !!text && foldText(text).includes(q)

export async function globalSearch(user: SessionUser, rawQuery: string, canSendNotices: boolean): Promise<SearchGroups> {
  const q = foldText(rawQuery)
  const empty: SearchGroups = { telas: [], documentos: [], secoes: [], chamados: [], pagamentos: [], relatorios: [] }
  if (!q) return empty
  const userId = Number(user.id)
  const isAdmin = user.role === 'ADMIN'
  // "#12" ou "12" também procura o chamado/pagamento de número 12
  const num = /^#?\d{1,9}$/.test(rawQuery.trim()) ? Number(rawQuery.trim().replace('#', '')) : null

  const telas = SCREENS
    .filter((s) => (s.admin ? isAdmin : s.notices ? canSendNotices : !s.module || canUseModule(user, s.module)))
    .filter((s) => has(`${s.title} ${s.keywords ?? ''}`, q))
    .slice(0, MAX)
    .map((s): SearchHit => ({ type: 'tela', title: s.title, subtitle: s.group, href: s.href }))

  const [docs, tickets, payments, reports] = await Promise.all([
    prisma.document.findMany({
      where: { AND: [visibleDocsWhere(user), { status: 'PUBLICADO' }] },
      select: { id: true, title: true, slug: true, category: true, summary: true, content: true },
      orderBy: { updatedAt: 'desc' },
      take: 2000,
    }),
    canUseModule(user, 'CHAMADOS')
      ? prisma.ticket.findMany({
          where: { AND: [visibleTickets({ id: userId, name: '', isStaff: isAdmin, sectorName: null }), { OR: [
            { title: { contains: rawQuery.trim(), mode: 'insensitive' } },
            { requesterName: { contains: rawQuery.trim(), mode: 'insensitive' } },
            ...(num ? [{ id: num }] : []),
          ] }] },
          select: { id: true, title: true, status: true, requesterName: true },
          orderBy: { lastActivityAt: 'desc' },
          take: MAX,
        })
      : [],
    canUseModule(user, 'PAGAMENTOS')
      ? (async () => {
          const agent = await prisma.paymentAgent.findFirst({ where: { userId, user: { isActive: true } }, select: { userId: true } })
          return prisma.paymentRequest.findMany({
            where: { AND: [visiblePayments({ id: userId, name: '', isAgent: !!agent, isAdmin, sectorName: null }), { OR: [
              { requesterName: { contains: rawQuery.trim(), mode: 'insensitive' } },
              { payee: { contains: rawQuery.trim(), mode: 'insensitive' } },
              { notes: { contains: rawQuery.trim(), mode: 'insensitive' } },
              ...(num ? [{ id: num }] : []),
            ] }] },
            select: { id: true, method: true, requesterName: true, amount: true, status: true },
            orderBy: { createdAt: 'desc' },
            take: MAX,
          })
        })()
      : [],
    canUseModule(user, 'RELATORIOS')
      ? visibleReports({ id: userId, name: '', role: user.role ?? 'LEITOR', sectorId: null, sectorName: null, isAdmin })
      : [],
  ])

  const documentos: SearchHit[] = []
  const secoes: SearchHit[] = []
  const hits = docs.map((d) => matchDoc(d, rawQuery)).filter((h) => h !== null)
  for (const h of hits) {
    const cat = CATEGORIES.find((c) => c.value === h.category)
    const href = `/docs/${cat?.slug ?? 'projetos'}/${h.slug}`
    if (h.titleHit && documentos.length < MAX) documentos.push({ type: 'documento', title: h.title, subtitle: h.summary || cat?.label || '', href })
    for (const s of h.sections) if (secoes.length < MAX) secoes.push({ type: 'secao', title: s, subtitle: h.title, href: `${href}?secao=${encodeURIComponent(s)}` })
  }

  return {
    telas,
    documentos,
    secoes,
    chamados: tickets.map((t) => ({ type: 'chamado', title: `#${t.id} ${t.title}`, subtitle: `${statusInfo(t.status).label} · ${t.requesterName}`, href: `/chamados/${t.id}` })),
    pagamentos: payments.map((p) => ({
      type: 'pagamento',
      title: `#${p.id} ${p.requesterName}`,
      subtitle: `${p.method === 'PIX' ? 'PIX' : 'Boleto'} · ${formatAmount(Number(p.amount))} · ${paymentStatusInfo(p.status).label}`,
      href: `/pagamentos/${p.id}`,
    })),
    relatorios: reports
      .filter((r) => has(`${r.name} ${r.description ?? ''} ${r.sector.name}`, q))
      .slice(0, MAX)
      .map((r) => ({
        type: 'relatorio',
        title: r.name,
        subtitle: r.sector.name,
        // Relatório pronto abre na EVA; o de link abre o endereço cadastrado
        href: r.kind === 'LINK' ? (r.url || `/relatorios/${r.sector.slug}`) : `/relatorios/${r.sector.slug}/${r.id}`,
      })),
  }
}
