export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { getNoticeUser } from '@/lib/notices-server'

/** Encerra o aviso agora: some da central de todos os destinatários. Só o autor ou um administrador. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getNoticeUser()
  if (!user?.canSend) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const notice = await prisma.notice.findUnique({ where: { id }, select: { authorId: true, closedAt: true } })
  if (!notice) return NextResponse.json({ error: 'Aviso não encontrado.' }, { status: 404 })
  if (!user.isAdmin && notice.authorId !== user.id) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  if (!notice.closedAt) {
    await prisma.notice.update({ where: { id }, data: { closedAt: new Date(), closedById: user.id } })
    await audit(user.id, 'CLOSE_NOTICE', 'notice', id)
  }
  return NextResponse.json({ ok: true })
}
