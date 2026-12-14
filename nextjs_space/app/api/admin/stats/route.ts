export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'

export async function GET() {
  const session = await auth()
  const user = session?.user as any
  if (!user || user.role !== 'ADMIN') return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const [totalUsers, activeUsers, totalDocs, publishedDocs, countsByCategory, countsByStatus] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.document.count(),
    prisma.document.count({ where: { status: 'PUBLICADO' } }),
    prisma.document.groupBy({ by: ['category'], where: { status: 'PUBLICADO' }, _count: true }),
    prisma.document.groupBy({ by: ['status'], _count: true }),
  ])

  return NextResponse.json({
    totalUsers, activeUsers, totalDocs, publishedDocs,
    countsByCategory: countsByCategory ?? [],
    countsByStatus: countsByStatus ?? [],
  })
}
