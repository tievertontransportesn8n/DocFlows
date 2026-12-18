export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit, listChanges } from '@/lib/audit'
import { getSessionUser, isAdmin } from '@/lib/permissions'
import { parseId } from '@/lib/payment-service'

/** Usuários ativos e quem atende os pagamentos. Só administradores. */
export async function GET() {
  const user = await getSessionUser()
  if (!isAdmin(user)) return NextResponse.json({ error: 'Acesso restrito a administradores.' }, { status: 403 })
  const [users, agents] = await Promise.all([
    prisma.user.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, username: true, jobTitle: true, sector: { select: { name: true } } },
    }),
    prisma.paymentAgent.findMany({ select: { userId: true } }),
  ])
  return NextResponse.json({
    users: users.map((u) => ({ id: u.id, name: u.name, username: u.username, jobTitle: u.jobTitle, sectorName: u.sector?.name ?? null })),
    agentIds: agents.map((a) => a.userId),
  })
}

/** Troca a lista de atendentes pela enviada. */
export async function PUT(req: Request) {
  const user = await getSessionUser()
  if (!isAdmin(user)) return NextResponse.json({ error: 'Acesso restrito a administradores.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!Array.isArray(body?.userIds)) return NextResponse.json({ error: 'Lista inválida.' }, { status: 400 })
  const wanted = [...new Set(body.userIds.map(parseId).filter((id: number | null): id is number => id !== null))] as number[]
  const valid = await prisma.user.findMany({ where: { id: { in: wanted }, isActive: true }, select: { id: true, name: true } })
  const ids = valid.map((u) => u.id)

  const before = await prisma.paymentAgent.findMany({ select: { user: { select: { name: true } } } })
  await prisma.$transaction([
    prisma.paymentAgent.deleteMany({ where: { userId: { notIn: ids } } }),
    prisma.paymentAgent.createMany({ data: ids.map((userId) => ({ userId })), skipDuplicates: true }),
  ])
  const names = (list: string[]) => list.sort((a, b) => a.localeCompare(b, 'pt-BR')).join(', ') || 'Ninguém'
  await audit(user!.id, 'UPDATE_PAYMENT_AGENTS', 'payment_agents', null, {
    name: 'Atendentes de pagamentos',
    changes: listChanges([['Atendentes', names(before.map((a) => a.user.name)), names(valid.map((u) => u.name))]]),
  })
  return NextResponse.json({ agentIds: ids })
}
