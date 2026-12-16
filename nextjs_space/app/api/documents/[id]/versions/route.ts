export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { auth } from '@/auth'
import { audit } from '@/lib/audit'
import { docScreen } from '@/lib/audit-catalog'
import { canViewDocument } from '@/lib/permissions'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const doc = await prisma.document.findUnique({ where: { id: Number(id) } })
  if (!doc || !canViewDocument(session.user as any, doc)) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

  const versions = await prisma.documentVersion.findMany({
    where: { documentId: Number(id) },
    orderBy: { version: 'desc' },
    include: { author: { select: { name: true } } },
  })
  return NextResponse.json(versions)
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  const user = session.user as any

  const { version: restoreVersion } = await req.json()
  if (!restoreVersion) return NextResponse.json({ error: 'Versão obrigatória' }, { status: 400 })

  const ver = await prisma.documentVersion.findFirst({
    where: { documentId: Number(id), version: Number(restoreVersion) },
  })
  if (!ver) return NextResponse.json({ error: 'Versão não encontrada' }, { status: 404 })

  const doc = await prisma.document.findUnique({ where: { id: Number(id) } })
  if (!doc || !canViewDocument(user, doc)) return NextResponse.json({ error: 'Documento não encontrado' }, { status: 404 })

  if (user.role !== 'ADMIN' && String(doc.authorId) !== user.id) {
    return NextResponse.json({ error: 'Sem permissão para restaurar' }, { status: 403 })
  }

  const newVersion = doc.currentVersion + 1
  await prisma.document.update({
    where: { id: Number(id) },
    data: {
      title: ver.title,
      content: ver.content,
      summary: ver.summary,
      currentVersion: newVersion,
    },
  })

  await prisma.documentVersion.create({
    data: {
      documentId: doc.id,
      version: newVersion,
      title: ver.title,
      content: ver.content,
      summary: ver.summary,
      authorId: Number(user.id),
      changeMessage: `Restaurado da versão ${restoreVersion}`,
    },
  })

  await audit(user.id, 'RESTORE_DOCUMENT', 'document', doc.id, { name: ver.title, details: `Versão ${restoreVersion} restaurada como versão ${newVersion}` }, { screen: docScreen(doc.category) })
  return NextResponse.json({ ok: true, version: newVersion })
}
