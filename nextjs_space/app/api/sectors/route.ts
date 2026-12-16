export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { audit } from '@/lib/audit'

export async function GET() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const sectors = await prisma.sector.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { coordinations: true, users: true } } } })
  return NextResponse.json(sectors)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  const { name, description } = await req.json()
  if (!name) return NextResponse.json({ error: 'Nome obrigatório' }, { status: 400 })
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const sector = await prisma.sector.create({ data: { name, slug, description: description ?? null } })
  await audit(user.id, 'CREATE_SECTOR', 'sector', sector.id, { name: sector.name })
  return NextResponse.json(sector, { status: 201 })
}
