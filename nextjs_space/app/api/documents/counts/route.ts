export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getSessionUser, visibleDocsWhere } from '@/lib/permissions'

export async function GET() {
  const user = await getSessionUser()
  if (!user) return NextResponse.json({}, { status: 401 })
  try {
    const counts = await prisma.document.groupBy({
      by: ['category'],
      where: { AND: [visibleDocsWhere(user), { status: 'PUBLICADO' }] },
      _count: true,
    })
    const result: Record<string, number> = {}
    for (const c of counts ?? []) {
      result[c.category] = c._count
    }
    return NextResponse.json(result)
  } catch {
    return NextResponse.json({})
  }
}
