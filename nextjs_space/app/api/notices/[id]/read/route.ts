export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getNoticeUser } from '@/lib/notices-server'

/** Confirma a leitura do aviso pelo próprio usuário. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getNoticeUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  // Só grava na primeira confirmação; confirmar de novo não altera a data.
  await prisma.noticeRecipient.updateMany({ where: { noticeId: id, userId: user.id, readAt: null }, data: { readAt: new Date() } })
  return NextResponse.json({ ok: true })
}
