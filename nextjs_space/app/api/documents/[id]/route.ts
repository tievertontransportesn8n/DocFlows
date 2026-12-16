export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { audit, listChanges } from '@/lib/audit'
import { docScreen } from '@/lib/audit-catalog'
import { STATUS_LABELS, VISIBILITY_LABELS, getCategoryByValue } from '@/lib/constants'
import { canEditDocument, canViewDocument } from '@/lib/permissions'
import { canUseModule, docModule } from '@/lib/modules'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const doc = await prisma.document.findUnique({
    where: { id: Number(id) },
    include: { author: { select: { name: true } }, sector: true, coordination: true },
  })
  if (!doc || !canViewDocument(session.user as any, doc)) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })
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
  if (!canEditDocument(user, doc)) {
    return NextResponse.json({ error: 'Sem permissão' }, { status: 403 })
  }

  const body = await req.json()
  const { title, summary, content, category, visibility, sectorId, coordinationId, status: docStatus, changeMessage } = body
  if (category && !canUseModule(user, docModule(String(category)))) {
    return NextResponse.json({ error: 'Sem permissão nesta categoria' }, { status: 403 })
  }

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

  const statusChanged = updated.status !== doc.status
  const action = statusChanged && updated.status === 'PUBLICADO' ? 'PUBLISH_DOCUMENT'
    : statusChanged && updated.status === 'ARQUIVADO' ? 'ARCHIVE_DOCUMENT'
    : 'UPDATE_DOCUMENT'
  await audit(user.id, action, 'document', doc.id, {
    name: updated.title,
    details: [`Versão ${newVersion}`, updated.content !== doc.content && 'conteúdo alterado', changeMessage].filter(Boolean).join(' · '),
    changes: listChanges([
      ['Título', doc.title, updated.title],
      ['Resumo', doc.summary, updated.summary],
      ['Categoria', getCategoryByValue(doc.category)?.label, getCategoryByValue(updated.category)?.label],
      ['Visibilidade', VISIBILITY_LABELS[doc.visibility], VISIBILITY_LABELS[updated.visibility]],
      ['Situação', STATUS_LABELS[doc.status], STATUS_LABELS[updated.status]],
    ]),
  }, { screen: docScreen(updated.category) })

  return NextResponse.json(updated)
}
