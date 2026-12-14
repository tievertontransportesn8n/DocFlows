export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'

export async function GET() {
  try {
    const counts = await prisma.document.groupBy({
      by: ['category'],
      where: { status: 'PUBLICADO' },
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
