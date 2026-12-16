export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getTicketUser, parseId, visibleMessages, visibleTickets } from '@/lib/ticket-service'

/** Baixa um anexo, com a mesma regra de visibilidade do chamado e da mensagem. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getTicketUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos chamados.' }, { status: 403 })

  const file = await prisma.ticketAttachment.findFirst({
    where: {
      id: parseId((await params).id) ?? 0,
      ticket: visibleTickets(user),
      OR: [{ messageId: null }, { message: visibleMessages(user) }],
    },
  })
  if (!file) return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })

  // Só imagens abrem no navegador; o resto é sempre baixado.
  const disposition = file.mimeType.startsWith('image/') ? 'inline' : 'attachment'
  return new Response(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    },
  })
}
