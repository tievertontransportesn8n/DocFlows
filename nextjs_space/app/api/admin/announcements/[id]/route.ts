export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit, listChanges } from '@/lib/audit'
import { getCurrentUser } from '@/lib/screen-access'
import { kindLabel } from '@/lib/announcements'
import { parseAnnouncement, removeUnusedImages, serializeAnnouncement } from '@/lib/announcements-server'

type Context = { params: Promise<{ id: string }> }

const showDate = (d: Date | null) =>
  d ? d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : 'Indefinido'

async function findAnnouncement({ params }: Context) {
  const id = Number((await params).id)
  return Number.isInteger(id) ? prisma.announcement.findUnique({ where: { id } }) : null
}

export async function PUT(req: Request, ctx: Context) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const before = await findAnnouncement(ctx)
  if (!before) return NextResponse.json({ error: 'Novidade não encontrada.' }, { status: 404 })

  const parsed = await parseAnnouncement(await req.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const saved = await prisma.announcement.update({ where: { id: before.id }, data: parsed.data })
  const contentChanged = before.content !== saved.content || before.imageId !== saved.imageId
  const changes = listChanges([
    ['Onde aparece', kindLabel(before.kind), kindLabel(saved.kind)],
    ['Título', before.title, saved.title],
    ['Destino', before.linkUrl, saved.linkUrl],
    ['Entra em vigor', showDate(before.startsAt), showDate(saved.startsAt)],
    ['Expira em', showDate(before.expiresAt), showDate(saved.expiresAt)],
    ['Tempo na tela', `${before.displaySeconds} s`, `${saved.displaySeconds} s`],
  ])
  if (changes.length || contentChanged) {
    await audit(user.id, 'UPDATE_ANNOUNCEMENT', 'announcement', saved.id, {
      name: saved.title, changes, details: contentChanged ? 'Conteúdo alterado' : undefined,
    })
  }
  await removeUnusedImages()
  return NextResponse.json(serializeAnnouncement(saved))
}

export async function DELETE(_req: Request, ctx: Context) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const found = await findAnnouncement(ctx)
  if (!found) return NextResponse.json({ error: 'Novidade não encontrada.' }, { status: 404 })

  // deleteMany não falha se outro clique já tiver excluído.
  const { count } = await prisma.announcement.deleteMany({ where: { id: found.id } })
  if (count) await audit(user.id, 'DELETE_ANNOUNCEMENT', 'announcement', found.id, { name: found.title })
  await removeUnusedImages()
  return NextResponse.json({ ok: true })
}
