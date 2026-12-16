export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { audit } from '@/lib/audit'
import { docScreen } from '@/lib/audit-catalog'
import { STATUS_LABELS } from '@/lib/constants'
import { visibleDocsWhere } from '@/lib/permissions'
import { canUseModule, docModule } from '@/lib/modules'

export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const user = session.user as any

  const category = req.nextUrl.searchParams.get('category')
  const status = req.nextUrl.searchParams.get('status')

  const filters: any = {}
  if (category) filters.category = category
  if (status) filters.status = status
  const where = { AND: [visibleDocsWhere(user), filters] }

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
  if (!canUseModule(user, docModule(String(category)))) return NextResponse.json({ error: 'Sem permissão nesta categoria' }, { status: 403 })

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

  await audit(user.id, 'CREATE_DOCUMENT', 'document', doc.id, { name: doc.title, details: `Situação: ${STATUS_LABELS[doc.status]}` }, { screen: docScreen(doc.category) })
  return NextResponse.json(doc, { status: 201 })
}
