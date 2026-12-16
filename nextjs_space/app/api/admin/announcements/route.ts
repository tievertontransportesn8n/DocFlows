export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { getCurrentUser } from '@/lib/screen-access'
import { parseAnnouncement, removeUnusedImages, serializeAnnouncement } from '@/lib/announcements-server'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const rows = await prisma.announcement.findMany({ orderBy: [{ startsAt: 'desc' }, { id: 'desc' }] })
  return NextResponse.json(rows.map(serializeAnnouncement))
}

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const parsed = await parseAnnouncement(await req.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const created = await prisma.announcement.create({ data: parsed.data })
  await audit(user.id, 'CREATE_ANNOUNCEMENT', 'announcement', created.id, { name: created.title })
  await removeUnusedImages()
  return NextResponse.json(serializeAnnouncement(created), { status: 201 })
}
