export const dynamic = 'force-dynamic'

import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'

function optionalId(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || value === 'none') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * Grava perfil/setor/coordenação/status do usuário vindo do banco externo
 * na tabela local `users` (chave: username ou e-mail).
 */
export async function PUT(req: Request) {
  const current = await getCurrentUser()
  if (!current?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const roleId = Number(body.roleId)
  if (!Number.isFinite(roleId)) return NextResponse.json({ error: 'Selecione um perfil.' }, { status: 400 })

  const username = String(body.username ?? '').trim().toLowerCase() || null
  const email = String(body.email ?? '').trim().toLowerCase() || null
  if (!username && !email) {
    return NextResponse.json(
      { error: 'A linha não possui usuário nem e-mail. Mapeie a coluna de usuário ou e-mail com F2.' },
      { status: 400 },
    )
  }

  const name = String(body.name ?? '').trim() || username || email || 'Usuário'
  const sectorId = optionalId(body.sectorId)
  const coordinationId = optionalId(body.coordinationId)
  const isActive = body.isActive !== false

  let existing = username ? await prisma.user.findUnique({ where: { username } }) : null
  if (!existing && email) existing = await prisma.user.findUnique({ where: { email } })

  if (existing) {
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        name,
        roleId,
        sectorId,
        coordinationId,
        isActive,
        ...(username && !existing.username ? { username } : {}),
      },
      include: { role: true, sector: true, coordination: true },
    })
    await audit(current.id, 'UPDATE_USER_PERMISSION', 'user', updated.id, { roleId, sectorId })
    return NextResponse.json({ ok: true, user: updated })
  }

  let finalEmail = email
  if (!finalEmail) {
    const base = (username || 'usuario').replace(/[^a-z0-9._-]/g, '') || 'usuario'
    finalEmail = `${base}@diretorio.local`
    let n = 1
    while (await prisma.user.findUnique({ where: { email: finalEmail } })) {
      finalEmail = `${base}${n++}@diretorio.local`
    }
  }

  const created = await prisma.user.create({
    data: {
      name,
      username,
      email: finalEmail,
      passwordHash: await bcrypt.hash(randomUUID(), 10),
      roleId,
      sectorId,
      coordinationId,
      isActive,
    },
    include: { role: true, sector: true, coordination: true },
  })
  await audit(current.id, 'CREATE_USER_PERMISSION', 'user', created.id, { roleId, sectorId })
  return NextResponse.json({ ok: true, user: created })
}
