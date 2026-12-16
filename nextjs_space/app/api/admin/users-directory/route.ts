export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { assertReadOnlySql, loadDataSource } from '@/lib/external-db'
import { queryUsers } from '@/lib/users-mapping'
import { ensureUsersDirectory, pruneStaleFields, syncFieldsFromColumns } from '@/lib/users-directory'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  try {
    const screen = await ensureUsersDirectory()
    const [dataSources, roles] = await Promise.all([
      prisma.dataSource.findMany({ where: { isActive: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      prisma.role.findMany({ orderBy: { id: 'asc' }, select: { id: true, name: true, label: true } }),
    ])

    return NextResponse.json({
      screen: { id: screen.id, dataSourceId: screen.dataSourceId, baseSql: screen.baseSql },
      dataSources,
      roles,
      fields: screen.fields,
    })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Falha ao carregar a origem de usuários.' }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const dataSourceId = Number(body.dataSourceId)
  if (!Number.isFinite(dataSourceId)) return NextResponse.json({ error: 'Selecione uma fonte de dados.' }, { status: 400 })

  let baseSql: string
  try {
    baseSql = assertReadOnlySql(String(body.baseSql ?? ''))
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 400 })
  }

  try {
    const screen = await ensureUsersDirectory()
    const cfg = await loadDataSource(dataSourceId)
    const result = await queryUsers(cfg, baseSql, screen.fields)
    const updated = await prisma.screen.update({
      where: { id: screen.id },
      data: { dataSourceId, baseSql },
      include: { dataSource: { select: { name: true } } },
    })
    await audit(user.id, 'UPDATE_USERS_DIRECTORY', 'screen', screen.id, {
      name: updated.dataSource.name,
      details: screen.baseSql !== baseSql ? 'Consulta SQL alterada' : undefined,
    })

    await pruneStaleFields(screen.id, result.columns)
    const fields = await syncFieldsFromColumns(screen.id, result.columns)
    return NextResponse.json({ ok: true, screen: { id: updated.id, dataSourceId, baseSql }, fields, columns: result.columns, rowCount: result.rowCount })
  } catch (e: any) {
    console.error('UPDATE_USERS_DIRECTORY', e)
    return NextResponse.json({ error: e?.message || 'Falha ao salvar a origem de usuários.' }, { status: 400 })
  }
}
