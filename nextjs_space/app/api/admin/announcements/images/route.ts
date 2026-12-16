export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser } from '@/lib/screen-access'
import { IMAGE_MAX_BYTES, IMAGE_MAX_MB } from '@/lib/announcements'

/** Tipo real do arquivo pelos primeiros bytes, sem confiar no que o navegador informa. */
function detectType(b: Buffer): string | null {
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'image/gif'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const tooBig = NextResponse.json({ error: `A imagem pode ter até ${IMAGE_MAX_MB} MB.` }, { status: 413 })
  if (Number(req.headers.get('content-length')) > IMAGE_MAX_BYTES) return tooBig
  const data = Buffer.from(await req.arrayBuffer())
  if (data.length > IMAGE_MAX_BYTES) return tooBig
  const mimeType = detectType(data)
  if (!mimeType) return NextResponse.json({ error: 'Use uma imagem PNG, JPG, GIF ou WebP.' }, { status: 400 })

  const image = await prisma.announcementImage.create({ data: { mimeType, data }, select: { id: true } })
  return NextResponse.json({ id: image.id }, { status: 201 })
}
