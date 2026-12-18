export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { canUseModule } from '@/lib/modules'
import { getSessionUser } from '@/lib/permissions'
import { reportSectors } from '@/lib/reports'
import { getCurrentUser } from '@/lib/screen-access'

export async function GET() {
  const user = await getCurrentUser()
  if (!user || !canUseModule(await getSessionUser(), 'RELATORIOS')) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  return NextResponse.json({ sectors: await reportSectors(user) })
}
