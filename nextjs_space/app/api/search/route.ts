export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json([], { status: 401 })

  const q = req.nextUrl.searchParams.get('q')?.trim()
  if (!q || q.length < 2) return NextResponse.json([])

  try {
    const results = await prisma.$queryRaw`
      SELECT id, title, slug, category
      FROM documents
      WHERE status = 'PUBLICADO'
        AND (title ILIKE ${'%' + q + '%'} OR summary ILIKE ${'%' + q + '%'} OR content ILIKE ${'%' + q + '%'})
      ORDER BY updated_at DESC
      LIMIT 20
    ` as any[]
    return NextResponse.json(results ?? [])
  } catch (e: any) {
    console.error('Search error:', e)
    return NextResponse.json([])
  }
}
