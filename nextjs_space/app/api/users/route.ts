export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { parseUserAccess, USERNAME_PATTERN } from '@/lib/user-access'
import { userSummary } from '@/lib/user-audit'

const publicFields = {
  id: true, name: true, username: true, email: true, anydesk: true, jobTitle: true, orgLevel: true, isActive: true,
  blockedModules: true, createdAt: true, lastLoginAt: true, role: true, sector: true, coordination: true,
} as const

export async function GET() {
  const current = await getCurrentUser()
  if (!current?.isAdmin) return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  return NextResponse.json(await prisma.user.findMany({ orderBy: { name: 'asc' }, select: publicFields }))
}

/** Cria um usuário no banco interno do DocFlows. */
export async function POST(req: NextRequest) {
  const current = await getCurrentUser()
  if (!current?.isAdmin) return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido' }, { status: 400 })

  const username = String(body.username ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  try {
    const data = await parseUserAccess(body)
    if (!USERNAME_PATTERN.test(username)) throw new Error('Usuário deve ter de 3 a 60 caracteres (letras, números, ponto, hífen ou sublinhado).')
    if (password.length < 6) throw new Error('A senha deve ter ao menos 6 caracteres.')
    if (await prisma.user.findUnique({ where: { username }, select: { id: true } })) {
      return NextResponse.json({ error: 'Usuário já cadastrado.' }, { status: 409 })
    }
    const created = await prisma.user.create({
      data: { ...data, username, passwordHash: await bcrypt.hash(password, 10) },
      select: publicFields,
    })
    await audit(current.id, 'CREATE_USER', 'user', created.id, { name: created.name, details: userSummary(created) })
    return NextResponse.json(created, { status: 201 })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Não foi possível criar o usuário.' }, { status: 400 })
  }
}
