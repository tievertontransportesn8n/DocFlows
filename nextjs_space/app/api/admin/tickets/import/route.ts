export const dynamic = 'force-dynamic'
export const maxDuration = 300

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { describeQueryError, loadDataSource } from '@/lib/external-db'
import { importHesk } from '@/lib/hesk-import'
import { parseId } from '@/lib/ticket-service'

let running = false

/** Traz os chamados do HESK pela conexão escolhida. A origem é apenas lida. */
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const sourceId = parseId(body?.dataSourceId)
  if (!sourceId) return NextResponse.json({ error: 'Escolha a conexão de origem.' }, { status: 400 })
  if (running) return NextResponse.json({ error: 'Já existe uma importação em andamento.' }, { status: 409 })

  running = true
  try {
    const cfg = await loadDataSource(sourceId)
    const result = await importHesk(cfg).catch((e) => { throw describeQueryError(e, cfg) })
    const info = `${result.created} novo(s), ${result.updated} atualizado(s), ${result.messages} mensagem(ns)`
    const settings = { lastImportAt: new Date(), lastImportInfo: info }
    await prisma.ticketSettings.upsert({ where: { id: 1 }, update: settings, create: { id: 1, ...settings } })
    await audit(user.id, 'IMPORT_TICKETS', 'ticket', null, { name: 'Chamados do HESK', details: info })
    return NextResponse.json({ ...result, ...settings })
  } catch (e: any) {
    console.error('HESK_IMPORT', e?.message)
    return NextResponse.json({ error: `A importação falhou: ${String(e?.message ?? '').slice(0, 300)}` }, { status: 502 })
  } finally {
    running = false
  }
}
