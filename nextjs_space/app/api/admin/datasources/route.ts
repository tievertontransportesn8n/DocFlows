export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { encryptSecret } from '@/lib/crypto'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { testConnection } from '@/lib/external-db'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const items = await prisma.dataSource.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true, name: true, host: true, port: true, database: true, username: true,
      ssl: true, isActive: true, lastTestedAt: true, lastTestOk: true, lastTestMsg: true,
      authEnabled: true, authSql: true,
      _count: { select: { screens: true } },
    },
  })
  return NextResponse.json(items)
}

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const { name, host, port, database, username, password, ssl, authEnabled, authSql } = body
  if (!name || !host || !database || !username || !password) {
    return NextResponse.json({ error: 'Nome, host, database, usuário e senha são obrigatórios.' }, { status: 400 })
  }

  const portNum = Number(port) || 5432
  const test = await testConnection({ host, port: portNum, database, username, password, ssl: !!ssl })

  const created = await prisma.dataSource.create({
    data: {
      name: String(name).slice(0, 120),
      host: String(host).slice(0, 255),
      port: portNum,
      database: String(database).slice(0, 120),
      username: String(username).slice(0, 120),
      passwordEnc: encryptSecret(String(password)),
      ssl: !!ssl,
      authEnabled: !!authEnabled,
      authSql: authSql ? String(authSql).slice(0, 4000) : null,
      lastTestedAt: new Date(),
      lastTestOk: test.ok,
      lastTestMsg: test.message.slice(0, 500),
    },
    select: { id: true, name: true, host: true, port: true, database: true, username: true, ssl: true, isActive: true, lastTestOk: true, lastTestMsg: true, authEnabled: true, authSql: true },
  })

  await audit(user.id, 'CREATE_DATASOURCE', 'data_source', created.id, { name: created.name, host: created.host })
  return NextResponse.json({ ...created, test }, { status: 201 })
}
