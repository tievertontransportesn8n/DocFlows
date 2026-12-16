export const dynamic = 'force-dynamic'

import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { assertNotSelfLockout, parseUserAccess } from '@/lib/user-access'
import { userAuditInclude, userChanges, userSummary } from '@/lib/user-audit'

/**
 * Carrega/edita no DocFlows um usuário vindo do banco externo (chave: username).
 * Grava somente na tabela local `users`; o banco de origem nunca é alterado.
 */
export async function PUT(req: Request) {
  const current = await getCurrentUser()
  if (!current?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const username = String(body.username ?? '').trim().toLowerCase()
  if (!username) {
    return NextResponse.json({ error: 'A linha não possui usuário. Mapeie a coluna de usuário com F2.' }, { status: 400 })
  }
  if (username.length > 60) {
    return NextResponse.json({ error: 'O usuário excede 60 caracteres.' }, { status: 400 })
  }

  try {
    const data = await parseUserAccess(body)
    const existing = await prisma.user.findUnique({ where: { username }, include: userAuditInclude })
    if (existing) await assertNotSelfLockout(current.id, existing.id, data)

    const saved = existing
      ? await prisma.user.update({ where: { id: existing.id }, data, include: userAuditInclude })
      : await prisma.user.create({
          // Senha local aleatória: o acesso continua sendo validado no banco de origem.
          data: { ...data, username, passwordHash: await bcrypt.hash(randomUUID(), 10) },
          include: userAuditInclude,
        })
    await audit(current.id, existing ? 'UPDATE_USER_PERMISSION' : 'CREATE_USER_PERMISSION', 'user', saved.id, {
      name: saved.name,
      ...(existing ? { changes: userChanges(existing, saved) } : { details: userSummary(saved) }),
    })
    return NextResponse.json({ ok: true, user: { id: saved.id, username: saved.username } })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Não foi possível salvar.' }, { status: 400 })
  }
}
