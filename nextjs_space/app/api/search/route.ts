export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { visibleDocsWhere } from '@/lib/permissions'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json([], { status: 401 })

  const q = req.nextUrl.searchParams.get('q')?.trim()
  if (!q || q.length < 2) return NextResponse.json([])

  try {
    const contains = { contains: q, mode: 'insensitive' as const }
    const results = await prisma.document.findMany({
      where: { AND: [visibleDocsWhere(session.user as any), { status: 'PUBLICADO' }, { OR: [{ title: contains }, { summary: contains }, { content: contains }] }] },
      select: { id: true, title: true, slug: true, category: true },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    })
    return NextResponse.json(results)
  } catch (e: any) {
    console.error('Search error:', e)
    return NextResponse.json([])
  }
}
