export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getSessionUser } from '@/lib/permissions'
import { getNoticeUser } from '@/lib/notices-server'
import { globalSearch } from '@/lib/global-search'

/**
 * Busca do menu lateral: telas, documentos (títulos, resumos e seções), chamados,
 * pagamentos e relatórios, só no que a pessoa pode abrir. Ignora acentos.
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 100)
  try {
    const notices = await getNoticeUser()
    return NextResponse.json(await globalSearch(user, q, !!notices?.canSend))
  } catch (e: any) {
    console.error('Search error:', e)
    return NextResponse.json({ error: 'Falha na busca.' }, { status: 500 })
  }
}
