export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser } from '@/lib/screen-access'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  const image = await prisma.announcementImage.findUnique({ where: { id: (await params).id } })
  if (!image) return NextResponse.json({ error: 'Imagem não encontrada.' }, { status: 404 })
  return new NextResponse(new Uint8Array(image.data), {
    headers: {
      'Content-Type': image.mimeType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=31536000, immutable',
    },
  })
}
