export const dynamic = 'force-dynamic'
export const maxDuration = 300

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/screen-access'
import { loadDataSource } from '@/lib/external-db'
import { ImportRunningError, runTicketImport } from '@/lib/ticket-import'
import { parseId } from '@/lib/ticket-service'

/** Traz os chamados do HESK pela conexão escolhida. A origem é apenas lida. */
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const sourceId = parseId(body?.dataSourceId)
  if (!sourceId) return NextResponse.json({ error: 'Escolha a conexão de origem.' }, { status: 400 })

  try {
    return NextResponse.json(await runTicketImport(user.id, await loadDataSource(sourceId)))
  } catch (e: any) {
    if (e instanceof ImportRunningError) return NextResponse.json({ error: e.message }, { status: 409 })
    console.error('HESK_IMPORT', e?.message)
    return NextResponse.json({ error: `A importação falhou: ${String(e?.message ?? '').slice(0, 300)}` }, { status: 502 })
  }
}
