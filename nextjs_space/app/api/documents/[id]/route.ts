export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const doc = await prisma.document.findUnique({
    where: { id: Number(id) },
    include: { author: { select: { name: true } }, sector: true, coordination: true },
  })
  if (!doc) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
  return NextResponse.json(doc)
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const user = session.user as any

  const doc = await prisma.document.findUnique({ where: { id: Number(id) } })
  if (!doc) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

  // Permission check
  if (user.role !== 'ADMIN' && !user.canEditDocs && String(doc.authorId) !== user.id) {
    return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  }

  const body = await req.json()
  const { title, summary, content, category, visibility, sectorId, coordinationId, status: docStatus, changeMessage } = body

  const newVersion = doc.currentVersion + 1
  const updated = await prisma.document.update({
    where: { id: Number(id) },
    data: {
      title: title ?? doc.title,
      summary: summary !== undefined ? summary : doc.summary,
      content: content !== undefined ? content : doc.content,
      category: category ?? doc.category,
      visibility: visibility ?? doc.visibility,
      sectorId: sectorId !== undefined ? (sectorId ? Number(sectorId) : null) : doc.sectorId,
      coordinationId: coordinationId !== undefined ? (coordinationId ? Number(coordinationId) : null) : doc.coordinationId,
      status: docStatus ?? doc.status,
      currentVersion: newVersion,
      publishedAt: docStatus === 'PUBLICADO' ? new Date() : doc.publishedAt,
    },
  })

  await prisma.documentVersion.create({
    data: {
      documentId: doc.id,
      version: newVersion,
      title: updated.title,
      content: updated.content,
      summary: updated.summary,
      authorId: Number(user.id),
      changeMessage: changeMessage ?? null,
    },
  })

  return NextResponse.json(updated)
}
