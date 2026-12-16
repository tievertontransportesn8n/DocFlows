export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret, encryptSecret } from '@/lib/crypto'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { testConnection } from '@/lib/external-db'

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const dsId = Number(id)
  if (!Number.isFinite(dsId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const data: Record<string, unknown> = {}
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

  const saved = await prisma.dataSource.update({ where: { id: dsId }, data })
  const test = await testConnection({
    host: saved.host, port: saved.port, database: saved.database, username: saved.username,
    password: decryptSecret(saved.passwordEnc), ssl: saved.ssl,
  })
  const updated = await prisma.dataSource.update({
    where: { id: dsId },
    data: { lastTestedAt: new Date(), lastTestOk: test.ok, lastTestMsg: test.message.slice(0, 500) },
    select: { id: true, name: true, host: true, port: true, database: true, username: true, ssl: true, isActive: true, lastTestOk: true, lastTestMsg: true, authEnabled: true, authSql: true },
  })

  await audit(user.id, 'UPDATE_DATASOURCE', 'data_source', dsId, { fields: Object.keys(data) })
  return NextResponse.json({ ...updated, test })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const dsId = Number(id)
  if (!Number.isFinite(dsId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  await prisma.dataSource.delete({ where: { id: dsId } })
  await audit(user.id, 'DELETE_DATASOURCE', 'data_source', dsId)
  return NextResponse.json({ ok: true })
}
