export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { audit } from '@/lib/audit'

export async function POST(req: Request) {
  try {
    const { username, password } = await req.json()
    if (!username || !password) {
      return NextResponse.json({ error: 'Usuário e senha são obrigatórios.' }, { status: 400 })
    }
    const user = await prisma.user.findUnique({ where: { username: String(username).trim().toLowerCase() }, include: { role: true } })
    if (!user || !user.isActive) {
      await audit(user?.id ?? null, 'LOGIN_FAILED', 'session', null, {
        name: user ? undefined : String(username).slice(0, 60),
        details: user ? 'Usuário inativo' : 'Usuário não encontrado',
      })
      return NextResponse.json({ error: 'Credenciais inválidas.' }, { status: 401 })
    }
    const valid = await bcrypt.compare(password, user.passwordHash)
    if (!valid) {
      await audit(user.id, 'LOGIN_FAILED', 'session', null, { details: 'Senha incorreta' })
      return NextResponse.json({ error: 'Credenciais inválidas.' }, { status: 401 })
    }
    return NextResponse.json({ ok: true, user: { id: user.id, name: user.name, username: user.username, role: user.role.name } })
  } catch (e: any) {
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 })
  }
}
