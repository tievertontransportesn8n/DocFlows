export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser } from '@/lib/screen-access'
import { LOGS_PAGE_SIZE, activityQuery, activityWhere, parsePage } from '@/lib/log-filters'
import { maintainLogs } from '@/lib/log-maintenance'

export async function GET(req: NextRequest) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  await maintainLogs()
  const params = req.nextUrl.searchParams
  const where = activityWhere(params)
  const [items, total, users] = await Promise.all([
    prisma.auditLog.findMany({ ...activityQuery, where, skip: (parsePage(params) - 1) * LOGS_PAGE_SIZE, take: LOGS_PAGE_SIZE }),
    prisma.auditLog.count({ where }),
    prisma.user.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
  ])
  return NextResponse.json({ items, total, users, pageSize: LOGS_PAGE_SIZE })
}
