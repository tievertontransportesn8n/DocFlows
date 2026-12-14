export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import bcrypt from 'bcryptjs'

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const body = await req.json()
  const data: any = {}
  if (body.name) data.name = body.name
  if (body.email) data.email = body.email
  if (body.password) data.passwordHash = await bcrypt.hash(body.password, 10)
  if (body.roleId) data.roleId = Number(body.roleId)
  if (body.sectorId !== undefined) data.sectorId = body.sectorId ? Number(body.sectorId) : null
  if (body.coordinationId !== undefined) data.coordinationId = body.coordinationId ? Number(body.coordinationId) : null
  if (body.jobTitle !== undefined) data.jobTitle = body.jobTitle || null
  if (body.isActive !== undefined) data.isActive = body.isActive

  const updated = await prisma.user.update({ where: { id: Number(id) }, data })
  return NextResponse.json({ id: updated.id, name: updated.name, email: updated.email })
}
