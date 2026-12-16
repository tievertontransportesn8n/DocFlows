export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { activeNotice, getNoticeUser } from '@/lib/notices-server'
import { isNoticeType, type MyNotice } from '@/lib/notices'

const include = { notice: { include: { author: { select: { name: true } } } } } as const

type Row = { readAt: Date | null; notice: { id: number; title: string; message: string; type: string; createdAt: Date; endsAt: Date | null; author: { name: string } } }

const toNotice = ({ notice: n, readAt }: Row): MyNotice => ({
  id: n.id,
  title: n.title,
  message: n.message,
  type: isNoticeType(n.type) ? n.type : 'INFO',
  authorName: n.author.name,
  createdAt: n.createdAt.toISOString(),
  endsAt: n.endsAt?.toISOString() ?? null,
  readAt: readAt?.toISOString() ?? null,
})

/** Avisos do usuário logado: pendentes (não confirmados) e confirmados recentes, só os em vigor. */
export async function GET() {
  const user = await getNoticeUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })

  const notice = activeNotice()
  const [pending, recent] = await Promise.all([
    prisma.noticeRecipient.findMany({ where: { userId: user.id, readAt: null, notice }, include, orderBy: { notice: { createdAt: 'desc' } }, take: 50 }),
    prisma.noticeRecipient.findMany({ where: { userId: user.id, readAt: { not: null }, notice }, include, orderBy: { readAt: 'desc' }, take: 5 }),
  ])
  return NextResponse.json({ canSend: user.canSend, pending: pending.map(toNotice), recent: recent.map(toNotice) })
}
