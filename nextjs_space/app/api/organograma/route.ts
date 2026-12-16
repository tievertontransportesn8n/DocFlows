export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { listChanges } from '@/lib/audit'
import { ORG_LEVEL_LABEL, isOrgLevel, type OrgLevel } from '@/lib/org-chart'
import { getSessionUser } from '@/lib/permissions'
import { canUseModule } from '@/lib/modules'

function optionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 'none') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** Organograma: setores, coordenações e usuários com o nível hierárquico. */
export async function GET() {
  const current = await getCurrentUser()
  if (!current) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  if (!canUseModule(await getSessionUser(), 'ORGANOGRAMA')) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const [sectors, coordinations, users] = await Promise.all([
    prisma.sector.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, isActive: true } }),
    prisma.coordination.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, sectorId: true },
    }),
    prisma.user.findMany({
      orderBy: [{ orgOrder: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        name: true,
        username: true,
        jobTitle: true,
        orgLevel: true,
        orgOrder: true,
        isActive: true,
        sector: { select: { id: true, name: true } },
        coordination: { select: { id: true, name: true } },
        role: { select: { name: true, label: true } },
      },
    }),
  ])

  return NextResponse.json({ sectors, coordinations, users, canEdit: current.isAdmin })
}

/** Define cargo e nível hierárquico do usuário (somente administrador). */
export async function PUT(req: Request) {
  const current = await getCurrentUser()
  if (!current?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const userId = Number(body.userId)
  if (!Number.isFinite(userId)) return NextResponse.json({ error: 'Usuário inválido.' }, { status: 400 })

  const orgLevel = String(body.orgLevel ?? '').toUpperCase()
  if (!isOrgLevel(orgLevel)) {
    return NextResponse.json({ error: 'Nível hierárquico inválido.' }, { status: 400 })
  }

  const jobTitle = String(body.jobTitle ?? '').trim().slice(0, 120) || null
  const sectorId = optionalId(body.sectorId)
  const coordinationId = optionalId(body.coordinationId)
  const orgOrder = Number.isFinite(Number(body.orgOrder)) ? Number(body.orgOrder) : 0

  const exists = await prisma.user.findUnique({ where: { id: userId }, include: { sector: true, coordination: true } })
  if (!exists) return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 })

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      orgLevel: orgLevel as OrgLevel,
      jobTitle,
      sectorId,
      coordinationId,
      orgOrder,
    },
    select: {
      id: true,
      name: true,
      jobTitle: true,
      orgLevel: true,
      orgOrder: true,
      sector: { select: { id: true, name: true } },
      coordination: { select: { id: true, name: true } },
    },
  })

  await audit(current.id, 'UPDATE_ORG_CHART', 'user', updated.id, {
    name: updated.name,
    changes: listChanges([
      ['Nível', ORG_LEVEL_LABEL[exists.orgLevel], ORG_LEVEL_LABEL[updated.orgLevel]],
      ['Cargo', exists.jobTitle, updated.jobTitle],
      ['Setor', exists.sector?.name, updated.sector?.name],
      ['Coordenação', exists.coordination?.name, updated.coordination?.name],
      ['Ordem', exists.orgOrder, updated.orgOrder],
    ]),
  })
  return NextResponse.json({ ok: true, user: updated })
}
