export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { assertNotSelfLockout, parseUserAccess, USERNAME_PATTERN } from '@/lib/user-access'
import { userAuditInclude, userChanges } from '@/lib/user-audit'

/** Edita um usuário do banco interno do DocFlows. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const current = await getCurrentUser()
  if (!current?.isAdmin) return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const id = Number((await params).id)
  if (!Number.isSafeInteger(id)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })
  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const existing = await prisma.user.findUnique({ where: { id }, include: userAuditInclude })
  if (!existing) return NextResponse.json({ error: 'Usuário não encontrado.' }, { status: 404 })

  try {
    const data = await parseUserAccess(body)
    await assertNotSelfLockout(current.id, id, data)

    const username = String(body.username ?? '').trim().toLowerCase()
    if (username !== existing.username) {
      if (!USERNAME_PATTERN.test(username)) throw new Error('Usuário deve ter de 3 a 60 caracteres (letras, números, ponto, hífen ou sublinhado).')
      if (await prisma.user.findUnique({ where: { username }, select: { id: true } })) {
        return NextResponse.json({ error: 'Usuário já cadastrado.' }, { status: 409 })
      }
    }
    const password = String(body.password ?? '')
    if (password && password.length < 6) throw new Error('A senha deve ter ao menos 6 caracteres.')

    const updated = await prisma.user.update({
      where: { id },
      data: { ...data, username, ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
      include: userAuditInclude,
    })
    await audit(current.id, 'UPDATE_USER', 'user', id, {
      name: updated.name,
      details: password ? 'Senha alterada' : undefined,
      changes: userChanges(existing, updated),
    })
    return NextResponse.json({ id: updated.id, name: updated.name, username: updated.username })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Não foi possível salvar.' }, { status: 400 })
  }
}
