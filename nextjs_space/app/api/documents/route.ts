export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const user = session.user as any

  const category = req.nextUrl.searchParams.get('category')
  const status = req.nextUrl.searchParams.get('status')

  const where: any = {}
  if (category) where.category = category
  if (status) where.status = status

  // Visibility filter for non-admins
  if (user.role !== 'ADMIN') {
    where.OR = [
      { authorId: Number(user.id) },
      { status: 'PUBLICADO', visibility: 'PUBLICA' },
      ...(user.sectorId ? [{ status: 'PUBLICADO', visibility: 'SETOR', sectorId: user.sectorId }] : []),
      ...(user.coordinationId ? [{ status: 'PUBLICADO', visibility: 'COORDENACAO', coordinationId: user.coordinationId }] : []),
    ]
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: { author: { select: { name: true } } },
  })
  return NextResponse.json(docs)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const user = session.user as any
  if (!user.canCreateDocs) return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })

  const body = await req.json()
  const { title, summary, content, category, visibility, sectorId, coordinationId, status: docStatus } = body
  if (!title || !category) return NextResponse.json({ error: 'Título e categoria obrigatórios' }, { status: 400 })

  const slug = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + Date.now().toString(36)

  const doc = await prisma.document.create({
    data: {
      title,
      slug,
      summary: summary ?? null,
      content: content ?? '',
      category,
      visibility: visibility ?? 'PUBLICA',
      sectorId: sectorId ? Number(sectorId) : null,
      coordinationId: coordinationId ? Number(coordinationId) : null,
      authorId: Number(user.id),
      status: docStatus ?? 'RASCUNHO',
      publishedAt: docStatus === 'PUBLICADO' ? new Date() : null,
    },
  })

  // Create first version
  await prisma.documentVersion.create({
    data: {
      documentId: doc.id,
      version: 1,
      title: doc.title,
      content: doc.content,
      summary: doc.summary,
      authorId: Number(user.id),
      changeMessage: 'Versão inicial',
    },
  })

  return NextResponse.json(doc, { status: 201 })
}
