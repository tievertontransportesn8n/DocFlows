export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { getNoticeUser, onlineUserIds, selectableUsers } from '@/lib/notices-server'
import { MESSAGE_MAX, TITLE_MAX, isNoticeType, type SentNotice } from '@/lib/notices'

/** Avisos enviados: administradores veem todos; gestores e coordenadores, os próprios. */
export async function GET() {
  const user = await getNoticeUser()
  if (!user?.canSend) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })

  const rows = await prisma.notice.findMany({
    where: user.isAdmin ? {} : { authorId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      author: { select: { name: true } },
      recipients: { select: { userId: true, readAt: true, user: { select: { name: true } } }, orderBy: { user: { name: 'asc' } } },
    },
  })
  const now = Date.now()
  const items: SentNotice[] = rows.map((n) => ({
    id: n.id,
    title: n.title,
    message: n.message,
    type: isNoticeType(n.type) ? n.type : 'INFO',
    authorName: n.author.name,
    createdAt: n.createdAt.toISOString(),
    endsAt: n.endsAt?.toISOString() ?? null,
    closedAt: n.closedAt?.toISOString() ?? null,
    status: n.closedAt ? 'ENCERRADO' : n.endsAt && n.endsAt.getTime() <= now ? 'EXPIRADO' : 'ATIVO',
    total: n.recipients.length,
    read: n.recipients.filter((r) => r.readAt).length,
    recipients: n.recipients.map((r) => ({ id: r.userId, name: r.user.name, readAt: r.readAt?.toISOString() ?? null })),
  }))
  return NextResponse.json({ items })
}

/**
 * Envia um aviso. Destinatários:
 *  - ONLINE (somente administrador): todos que estão logados agora, exceto administradores.
 *  - USERS: os usuários escolhidos; gestor e coordenador só podem escolher do próprio setor.
 * A lista é gravada no envio: quem entrar depois não recebe um aviso para "logados no momento".
 */
export async function POST(req: NextRequest) {
  const user = await getNoticeUser()
  if (!user?.canSend) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  const title = String(body.title ?? '').trim().slice(0, TITLE_MAX)
  const message = String(body.message ?? '').trim().slice(0, MESSAGE_MAX)
  if (!title) return NextResponse.json({ error: 'Informe o título do aviso.' }, { status: 400 })
  if (!message) return NextResponse.json({ error: 'Escreva a mensagem do aviso.' }, { status: 400 })
  const type = isNoticeType(body.type) ? body.type : 'INFO'

  let endsAt: Date | null = null
  if (body.endsAt) {
    endsAt = new Date(String(body.endsAt))
    if (Number.isNaN(endsAt.getTime())) return NextResponse.json({ error: 'Data de encerramento inválida.' }, { status: 400 })
    if (endsAt.getTime() <= Date.now()) return NextResponse.json({ error: 'O encerramento precisa ser no futuro.' }, { status: 400 })
  }

  const allowed = await selectableUsers(user)
  let recipientIds: number[]
  if (body.audience === 'ONLINE') {
    if (!user.isAdmin) return NextResponse.json({ error: 'Só administradores enviam para todos.' }, { status: 403 })
    const online = await onlineUserIds()
    recipientIds = allowed.filter((u) => online.has(u.id)).map((u) => u.id)
    if (!recipientIds.length) return NextResponse.json({ error: 'Não há outros usuários logados no momento.' }, { status: 400 })
  } else {
    const wanted = Array.isArray(body.userIds) ? [...new Set(body.userIds.map(Number))] : []
    if (!wanted.length) return NextResponse.json({ error: 'Escolha ao menos um destinatário.' }, { status: 400 })
    const ok = new Set(allowed.map((u) => u.id))
    if (wanted.some((id) => !ok.has(id as number))) {
      return NextResponse.json({ error: user.isAdmin ? 'Destinatário inválido.' : 'Você só pode enviar para usuários do seu setor.' }, { status: 403 })
    }
    recipientIds = wanted as number[]
  }

  const notice = await prisma.notice.create({
    data: {
      title, message, type, endsAt, authorId: user.id, sectorId: user.isAdmin ? null : user.sectorId,
      recipients: { create: recipientIds.map((userId) => ({ userId })) },
    },
    select: { id: true },
  })
  await audit(user.id, 'CREATE_NOTICE', 'notice', notice.id, { name: title })
  return NextResponse.json({ id: notice.id, recipients: recipientIds.length }, { status: 201 })
}
