export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { audit } from '@/lib/screen-access'
import { isOrgLevel } from '@/lib/org-chart'
import bcrypt from 'bcryptjs'

function optionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 'none') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export async function GET() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    include: { role: true, sector: true, coordination: true },
  })
  const safe = users.map((u: any) => ({
    id: u.id, name: u.name, username: u.username, email: u.email, jobTitle: u.jobTitle,
    orgLevel: u.orgLevel, isActive: u.isActive, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt,
    role: u.role, sector: u.sector, coordination: u.coordination,
  }))
  return NextResponse.json(safe)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })

  const name = String(body.name ?? '').trim()
  const email = String(body.email ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  const roleId = Number(body.roleId)
  const usernameRaw = String(body.username ?? '').trim().toLowerCase()
  const username = usernameRaw || null

  if (!name || !email || !password || !Number.isFinite(roleId)) {
    return NextResponse.json({ error: 'Nome, e-mail, senha e perfil são obrigatórios.' }, { status: 400 })
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ error: 'E-mail inválido.' }, { status: 400 })
  }
  if (password.length < 6) {
    return NextResponse.json({ error: 'A senha deve ter ao menos 6 caracteres.' }, { status: 400 })
  }
  if (username && !/^[a-z0-9._-]{3,60}$/.test(username)) {
    return NextResponse.json(
      { error: 'Usuário deve ter de 3 a 60 caracteres (letras, números, ponto, hífen ou sublinhado).' },
      { status: 400 },
    )
  }

  const role = await prisma.role.findUnique({ where: { id: roleId } })
  if (!role) return NextResponse.json({ error: 'Perfil inválido.' }, { status: 400 })

  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) return NextResponse.json({ error: 'E-mail já cadastrado.' }, { status: 409 })
  if (username) {
    const byUsername = await prisma.user.findUnique({ where: { username } })
    if (byUsername) return NextResponse.json({ error: 'Usuário já cadastrado.' }, { status: 409 })
  }

  const orgLevel = isOrgLevel(body.orgLevel) ? body.orgLevel : 'COLABORADOR'
  const passwordHash = await bcrypt.hash(password, 10)
  const newUser = await prisma.user.create({
    data: {
      name,
      username,
      email,
      passwordHash,
      roleId,
      sectorId: optionalId(body.sectorId),
      coordinationId: optionalId(body.coordinationId),
      jobTitle: String(body.jobTitle ?? '').trim() || null,
      orgLevel,
      isActive: body.isActive !== false,
    },
    include: { role: true, sector: true, coordination: true },
  })

  await audit(user.id ?? null, 'CREATE_USER', 'user', newUser.id, { username, roleId, orgLevel })

  return NextResponse.json(
    {
      id: newUser.id,
      name: newUser.name,
      username: newUser.username,
      email: newUser.email,
      orgLevel: newUser.orgLevel,
      role: newUser.role,
      sector: newUser.sector,
      coordination: newUser.coordination,
    },
    { status: 201 },
  )
}
