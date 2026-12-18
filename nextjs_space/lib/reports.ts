/** Relatórios: quem vê o quê e validação do cadastro. Usado somente no servidor. */
import { prisma } from '@/lib/db'
import { isReportKind, REPORT_KINDS, type ReportKind } from '@/lib/report-kinds'
import { DEFAULT_LIMIT, MAX_LIMIT, parseTimes } from '@/lib/reports/refresh'
import type { CurrentUser } from '@/lib/screen-access'

/**
 * ADMIN vê tudo. Os demais veem só o que foi liberado para o próprio usuário
 * ou para o setor inteiro. Sem liberação, ninguém além do ADMIN vê.
 */
export async function visibleReports(user: CurrentUser) {
  if (user.isAdmin) return prisma.report.findMany({ include: { sector: true }, orderBy: { name: 'asc' } })
  // Setor lido do banco: a troca de setor vale sem precisar entrar de novo
  const me = await prisma.user.findUnique({ where: { id: user.id }, select: { sectorId: true } })
  return prisma.report.findMany({
    where: {
      isActive: true,
      access: { some: { OR: [{ userId: user.id }, ...(me?.sectorId ? [{ sectorId: me.sectorId }] : [])] } },
    },
    include: { sector: true },
    orderBy: { name: 'asc' },
  })
}

/** Submenus: o ADMIN vê todos os setores ativos; os demais, só onde há relatório liberado. */
export async function reportSectors(user: CurrentUser) {
  const sectors = user.isAdmin
    ? await prisma.sector.findMany({ where: { isActive: true } })
    : [...new Map((await visibleReports(user)).map((r) => [r.sector.id, r.sector])).values()]
  return sectors.map((s) => ({ id: s.id, name: s.name, slug: s.slug })).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(Number))].filter((n) => Number.isSafeInteger(n) && n > 0) : [])

export async function parseReport(body: any) {
  const name = String(body?.name ?? '').trim()
  if (!name || name.length > 150) return { error: 'Informe o nome (até 150 caracteres).' }
  const url = String(body?.url ?? '').trim()
  if (url.length > 1000 || (url && !/^https?:\/\/\S+$/i.test(url))) return { error: 'O link precisa começar com http:// ou https://.' }
  const kind: ReportKind = isReportKind(body?.kind) ? body.kind : 'LINK'
  let dataSourceId: number | null = null
  if (REPORT_KINDS[kind].needsDatabase) {
    dataSourceId = Number(body?.dataSourceId)
    const source = Number.isSafeInteger(dataSourceId) ? await prisma.dataSource.findUnique({ where: { id: dataSourceId } }) : null
    if (!source?.isActive) return { error: 'Escolha a conexão do banco de dados.' }
    if (source.type !== 'postgresql') return { error: 'Este relatório usa PostgreSQL. Escolha uma conexão PostgreSQL.' }
  }
  // Limite diário de consultas ao banco e atualização automática por horário (só relatórios com banco)
  const needsDb = REPORT_KINDS[kind].needsDatabase
  const refreshLimit = needsDb && body?.refreshLimit !== undefined ? Number(body.refreshLimit) : DEFAULT_LIMIT
  if (!Number.isInteger(refreshLimit) || refreshLimit < 1 || refreshLimit > MAX_LIMIT) return { error: `O limite de atualizações por dia vai de 1 a ${MAX_LIMIT}.` }
  const autoTimes = needsDb ? parseTimes(body?.autoTimes) : []
  const autoRefresh = needsDb && body?.autoRefresh === true
  if (autoRefresh && autoTimes.length === 0) return { error: 'Informe ao menos um horário para a atualização automática.' }
  if (autoTimes.length > refreshLimit) return { error: `São ${autoTimes.length} horários automáticos, mas o limite é de ${refreshLimit} por dia. Aumente o limite ou remova horários.` }
  if (autoRefresh && autoTimes.length === refreshLimit) return { error: 'Os horários automáticos ocupam todo o limite do dia. Aumente o limite para sobrar atualizações manuais.' }
  const sectorId = Number(body?.sectorId)
  if (!Number.isSafeInteger(sectorId) || !(await prisma.sector.findUnique({ where: { id: sectorId } }))) return { error: 'Escolha o setor.' }

  const sectorIds = ids(body?.sectorIds)
  const userIds = ids(body?.userIds)
  if (sectorIds.length !== (await prisma.sector.count({ where: { id: { in: sectorIds } } }))) return { error: 'Setor não encontrado.' }
  if (userIds.length !== (await prisma.user.count({ where: { id: { in: userIds } } }))) return { error: 'Usuário não encontrado.' }

  return {
    data: {
      name,
      kind,
      dataSourceId,
      url: REPORT_KINDS[kind].needsDatabase ? null : url || null,
      description: String(body?.description ?? '').trim().slice(0, 500) || null,
      refreshLimit,
      autoRefresh,
      autoTimes,
      sectorId,
      isActive: body?.isActive !== false,
    },
    access: [...sectorIds.map((id) => ({ sectorId: id })), ...userIds.map((id) => ({ userId: id }))],
  }
}
