export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getPaymentUser, parseId, visiblePayments } from '@/lib/payment-service'

/** Baixa um arquivo, com a mesma regra de visibilidade do pedido. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getPaymentUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos pagamentos.' }, { status: 403 })

  const file = await prisma.paymentAttachment.findFirst({
    where: { id: parseId((await params).id) ?? 0, payment: visiblePayments(user) },
  })
  if (!file) return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 })

  // Imagens e PDF abrem no navegador (boletos e notas costumam ser PDF); o resto é baixado.
  const inline = file.mimeType.startsWith('image/') || file.mimeType === 'application/pdf'
  return new Response(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.mimeType,
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, no-store',
    },
  })
}
