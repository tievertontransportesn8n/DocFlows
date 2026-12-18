export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { audit } from '@/lib/audit'
import { prisma } from '@/lib/db'
import { parseReport } from '@/lib/reports'
import { getCurrentUser } from '@/lib/screen-access'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const [reports, sectors, users, dataSources] = await Promise.all([
    prisma.report.findMany({ include: { access: true }, orderBy: { name: 'asc' } }),
    prisma.sector.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, sectorId: true }, orderBy: { name: 'asc' } }),
    prisma.dataSource.findMany({ where: { isActive: true, type: 'postgresql' }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ])
  return NextResponse.json({ reports, sectors, users, dataSources })
}

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const parsed = await parseReport(await req.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const created = await prisma.report.create({ data: { ...parsed.data, access: { create: parsed.access } } })
  await audit(user.id, 'CREATE_REPORT', 'report', created.id, { name: created.name })
  return NextResponse.json(created, { status: 201 })
}
