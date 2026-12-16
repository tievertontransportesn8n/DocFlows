export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { getNoticeUser, onlineUserIds, selectableUsers } from '@/lib/notices-server'
import type { NoticeTarget } from '@/lib/notices'

/** Usuários que o remetente pode escolher, com a indicação de quem está logado agora. */
export async function GET() {
  const user = await getNoticeUser()
  if (!user?.canSend) return NextResponse.json({ error: 'Sem permissão.' }, { status: 403 })
  const [users, online] = await Promise.all([selectableUsers(user), onlineUserIds()])
  const targets: NoticeTarget[] = users.map((u) => ({ id: u.id, name: u.name, sectorName: u.sector?.name ?? null, online: online.has(u.id) }))
  return NextResponse.json({ isAdmin: user.isAdmin, targets })
}
