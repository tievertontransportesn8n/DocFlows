export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import bcrypt from 'bcryptjs'

export async function POST(req: Request) {
  try {
    const { name, email, password } = await req.json()
    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Todos os campos são obrigatórios.' }, { status: 400 })
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'A senha deve ter pelo menos 6 caracteres.' }, { status: 400 })
    }
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) {
      return NextResponse.json({ error: 'Este e-mail já está cadastrado.' }, { status: 409 })
    }
    const leitorRole = await prisma.role.findUnique({ where: { name: 'LEITOR' } })
    if (!leitorRole) {
      return NextResponse.json({ error: 'Perfil padrão não encontrado. Contate o administrador.' }, { status: 500 })
    }
    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.user.create({
      data: { name, email, passwordHash, roleId: leitorRole.id },
    })
    return NextResponse.json({ ok: true, user: { id: user.id, name: user.name, email: user.email } }, { status: 201 })
  } catch (e: any) {
    console.error('Signup error:', e)
    return NextResponse.json({ error: 'Erro interno.' }, { status: 500 })
  }
}
