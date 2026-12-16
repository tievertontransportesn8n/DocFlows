export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { decryptSecret } from '@/lib/crypto'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { testConnection } from '@/lib/external-db'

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
  const password = body?.password ? String(body.password) : decryptSecret(ds.passwordEnc)

  const result = await testConnection({
    host: body?.host ? String(body.host) : ds.host,
    port: Number(body?.port) || ds.port,
    database: body?.database ? String(body.database) : ds.database,
    username: body?.username ? String(body.username) : ds.username,
    password,
    ssl: body?.ssl !== undefined ? !!body.ssl : ds.ssl,
  })

  await prisma.dataSource.update({
    where: { id: dsId },
    data: { lastTestedAt: new Date(), lastTestOk: result.ok, lastTestMsg: result.message.slice(0, 500) },
  })

  await audit(user.id, 'TEST_DATASOURCE', 'data_source', dsId, { name: ds.name, details: result.ok ? 'Conexão bem-sucedida' : 'Falha na conexão' })
  return NextResponse.json(result)
}
