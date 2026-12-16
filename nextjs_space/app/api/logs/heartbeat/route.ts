export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { touchSession } from '@/lib/user-sessions'
import { maintainLogsHourly } from '@/lib/log-maintenance'

export async function POST() {
  const session = await auth()
  const user = session?.user as any
  if (!user?.id) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  try {
    await touchSession(Number(user.id), user.loginId)
    await maintainLogsHourly()
  } catch (e) {
    console.error('HEARTBEAT', e)
    return NextResponse.json({ error: 'Falha ao registrar sessão.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
