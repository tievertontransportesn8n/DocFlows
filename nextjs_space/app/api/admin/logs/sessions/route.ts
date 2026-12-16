export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser } from '@/lib/screen-access'
import { LOGS_PAGE_SIZE, parsePage, sessionsQuery, sessionsWhere } from '@/lib/log-filters'
import { maintainLogs } from '@/lib/log-maintenance'

export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  await maintainLogs()
  const params = req.nextUrl.searchParams
  const where = sessionsWhere(params)
  const [items, total] = await Promise.all([
    prisma.userSession.findMany({ ...sessionsQuery, where, skip: (parsePage(params) - 1) * LOGS_PAGE_SIZE, take: LOGS_PAGE_SIZE }),
    prisma.userSession.count({ where }),
  ])
  return NextResponse.json({ items, total, pageSize: LOGS_PAGE_SIZE })
}
