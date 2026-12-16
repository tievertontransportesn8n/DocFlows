export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { audit } from '@/lib/audit'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const sectorId = req.nextUrl.searchParams.get('sectorId')
  const where: any = {}
  if (sectorId) where.sectorId = Number(sectorId)
  const coordinations = await prisma.coordination.findMany({ where, orderBy: { name: 'asc' }, include: { sector: true, _count: { select: { users: true } } } })
  return NextResponse.json(coordinations)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  const { name, sectorId, description } = await req.json()
  if (!name || !sectorId) return NextResponse.json({ error: 'Nome e setor obrigatórios' }, { status: 400 })
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const coord = await prisma.coordination.create({ data: { name, slug, sectorId: Number(sectorId), description: description ?? null } })
  await audit(user.id, 'CREATE_COORDINATION', 'coordination', coord.id, { name: coord.name })
  return NextResponse.json(coord, { status: 201 })
}
