export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/screen-access'
import { getActiveAnnouncements } from '@/lib/announcements-server'

/** Novidades em vigor, para qualquer usuário autenticado. */
export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  return NextResponse.json(await getActiveAnnouncements())
}
