export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { audit } from '@/lib/audit'

export async function POST(req: Request) {
  try {
    const { name, username: rawUsername, password } = await req.json()
    const username = String(rawUsername ?? '').trim().toLowerCase()
    if (!name || !username || !password) {
      return NextResponse.json({ error: 'Todos os campos são obrigatórios.' }, { status: 400 })
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 })
    }
    if (!/^[a-z0-9._-]{3,60}$/.test(username)) {
      return NextResponse.json({ error: 'Usuário deve ter de 3 a 60 caracteres (letras, números, ponto, hífen ou sublinhado).' }, { status: 400 })
    }
    const existing = await prisma.user.findUnique({ where: { username } })
    if (existing) {
      return NextResponse.json({ error: 'Este usuário já está cadastrado.' }, { status: 409 })
    }
    const leitorRole = await prisma.role.findUnique({ where: { name: 'LEITOR' } })
    if (!leitorRole) {
      return NextResponse.json({ error: 'Perfil padrão não encontrado. Contate o administrador.' }, { status: 500 })
    }
    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { name, username, passwordHash, roleId: leitorRole.id },
    })
    await audit(user.id, 'SIGNUP', 'user', user.id, { name: user.name })
    return NextResponse.json({ ok: true, user: { id: user.id, name: user.name, username: user.username } }, { status: 201 })
  } catch (e: any) {
    console.error('Signup error:', e)
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 })
  }
}
