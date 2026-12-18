export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getPaymentUser } from '@/lib/payment-service'

/** Número do menu: pedidos em análise para a equipe; para o solicitante, os que aguardam informações dele. */
export async function GET() {
  const user = await getPaymentUser()
  if (!user) return NextResponse.json({ pending: 0 })
  const pending = await prisma.paymentRequest.count({
    where: user.isAgent ? { status: 'EM_ANALISE' } : { requesterId: user.id, status: 'AGUARDANDO_INFO' },
  })
  return NextResponse.json({ pending })
}
