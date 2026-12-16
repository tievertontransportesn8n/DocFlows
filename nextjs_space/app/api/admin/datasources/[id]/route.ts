export const dynamic = 'force-dynamic'
export const maxDuration = 300

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { encryptSecret } from '@/lib/crypto'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { listChanges } from '@/lib/audit'
import { testConnection, toConfig } from '@/lib/external-db'
import { isDbType } from '@/lib/db-types'
import { importAfterTest } from '@/lib/ticket-import'

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const dsId = Number(id)
  if (!Number.isFinite(dsId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  if (body.type !== undefined && !isDbType(body.type)) return NextResponse.json({ error: 'Tipo de banco não suportado.' }, { status: 400 })

  const data: Record<string, unknown> = {}
  if (body.type !== undefined) data.type = body.type
  if (body.name !== undefined) data.name = String(body.name).slice(0, 120)
  if (body.host !== undefined) data.host = String(body.host).slice(0, 255)
  if (body.port !== undefined) data.port = Number(body.port) || 5432
  if (body.database !== undefined) data.database = String(body.database).slice(0, 120)
  if (body.username !== undefined) data.username = String(body.username).slice(0, 120)
  if (body.ssl !== undefined) data.ssl = !!body.ssl
  if (body.isActive !== undefined) data.isActive = !!body.isActive
  if (body.authEnabled !== undefined) data.authEnabled = !!body.authEnabled
  if (body.authSql !== undefined) data.authSql = body.authSql ? String(body.authSql).slice(0, 4000) : null
  if (body.password) data.passwordEnc = encryptSecret(String(body.password))

  const before = await prisma.dataSource.findUnique({ where: { id: dsId } })
  const saved = await prisma.dataSource.update({ where: { id: dsId }, data })
  const cfg = toConfig(saved)
  const test = await testConnection(cfg)
  const updated = await prisma.dataSource.update({
    where: { id: dsId },
    data: { lastTestedAt: new Date(), lastTestOk: test.ok, lastTestMsg: test.message.slice(0, 500) },
    select: { id: true, name: true, type: true, host: true, port: true, database: true, username: true, ssl: true, isActive: true, lastTestOk: true, lastTestMsg: true, authEnabled: true, authSql: true },
  })

  await audit(user.id, 'UPDATE_DATASOURCE', 'data_source', dsId, {
    name: updated.name,
    changes: listChanges([
      ['Nome', before?.name, updated.name],
      ['Tipo de banco', before?.type, updated.type],
      ['Host', before?.host, updated.host],
      ['Porta', before?.port, updated.port],
      ['Database', before?.database, updated.database],
      ['Usuário', before?.username, updated.username],
      ['SSL', before?.ssl, updated.ssl],
      ['Ativa', before?.isActive, updated.isActive],
      ['Login externo', before?.authEnabled, updated.authEnabled],
    ]),
    details: [body.password && 'Senha alterada', before?.authSql !== updated.authSql && 'SQL de login alterado'].filter(Boolean).join('; ') || undefined,
  })
  return NextResponse.json({ ...updated, test: updated.isActive ? await importAfterTest(user.id, cfg, test) : test })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const dsId = Number(id)
  if (!Number.isFinite(dsId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const target = await prisma.dataSource.findUnique({ where: { id: dsId }, include: { _count: { select: { screens: true } } } })
  if (!target) return NextResponse.json({ error: 'Conexão não encontrada.' }, { status: 404 })
  // A exclusão apaga em cascata o mapeamento de usuários e derruba o login externo.
  if (target._count.screens > 0) {
    return NextResponse.json({ error: `A conexão "${target.name}" é a origem da aba Usuários. Escolha outra fonte em Usuários → Mapear campos antes de excluir.` }, { status: 409 })
  }
  if (target.authEnabled) {
    return NextResponse.json({ error: `A conexão "${target.name}" é usada no login dos usuários. Desative "Login por esta tabela de usuários" antes de excluir.` }, { status: 409 })
  }

  const deleted = await prisma.dataSource.delete({ where: { id: dsId } })
  await audit(user.id, 'DELETE_DATASOURCE', 'data_source', dsId, { name: deleted.name })
  return NextResponse.json({ ok: true })
}
