export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getPaymentUser } from '@/lib/payment-service'

/** Marca como lidos os avisos informados. Só alcança os da própria pessoa. */
export async function POST(req: Request) {
  const user = await getPaymentUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos pagamentos.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const ids = Array.isArray(body?.ids) ? body.ids.filter((id: unknown) => Number.isSafeInteger(id) && (id as number) > 0 && (id as number) <= 2147483647) : []
  if (!ids.length || ids.length > 50) return NextResponse.json({ error: 'Avisos inválidos.' }, { status: 400 })
  await prisma.paymentAlert.updateMany({ where: { id: { in: ids }, userId: user.id, readAt: null }, data: { readAt: new Date() } })
  return NextResponse.json({ ok: true })
}
