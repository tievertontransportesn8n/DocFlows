export const dynamic = 'force-dynamic'
export const maxDuration = 300

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { testConnection, toConfig } from '@/lib/external-db'
import { isDbType } from '@/lib/db-types'
import { importAfterTest } from '@/lib/ticket-import'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const dsId = Number(id)
  if (!Number.isFinite(dsId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const ds = await prisma.dataSource.findUnique({ where: { id: dsId } })
  if (!ds) return NextResponse.json({ error: 'Fonte de dados não encontrada.' }, { status: 404 })

  // Permite testar credenciais ainda não salvas
  const body = await req.json().catch(() => ({}))
  const saved = toConfig(ds)

  const result = await testConnection({
    type: isDbType(body?.type) ? body.type : saved.type,
    host: body?.host ? String(body.host) : ds.host,
    port: Number(body?.port) || ds.port,
    database: body?.database ? String(body.database) : ds.database,
    username: body?.username ? String(body.username) : ds.username,
    password: body?.password ? String(body.password) : saved.password,
    ssl: body?.ssl !== undefined ? !!body.ssl : ds.ssl,
  })

  await prisma.dataSource.update({
    where: { id: dsId },
    data: { lastTestedAt: new Date(), lastTestOk: result.ok, lastTestMsg: result.message.slice(0, 500) },
  })

  await audit(user.id, 'TEST_DATASOURCE', 'data_source', dsId, { name: ds.name, details: result.ok ? 'Conexão bem-sucedida' : 'Falha na conexão' })
  // Com credenciais ainda não salvas é só um teste: não importa nada.
  const onlySaved = !body || Object.keys(body).length === 0
  return NextResponse.json(onlySaved && ds.isActive ? await importAfterTest(user.id, saved, result) : result)
}
