export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/screen-access'
import { loadDataSource } from '@/lib/external-db'
import { queryUsers } from '@/lib/users-mapping'
import { ensureUsersDirectory, syncFieldsFromColumns } from '@/lib/users-directory'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  try {
    const screen = await ensureUsersDirectory()
    const cfg = await loadDataSource(screen.dataSourceId)
    const result = await queryUsers(cfg, screen.baseSql, screen.fields)
    const fields = await syncFieldsFromColumns(screen.id, result.columns)
    return NextResponse.json({ ...result, fields })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Falha ao consultar a origem de usuários.' }, { status: 502 })
  }
}
