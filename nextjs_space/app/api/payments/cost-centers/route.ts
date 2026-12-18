export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit } from '@/lib/audit'
import { cleanLine, getPaymentUser } from '@/lib/payment-service'
import { costCenterKey, PAYMENT_LIMITS } from '@/lib/payments'

/** Centros de custo dos pagamentos: só a equipe de pagamentos consulta e cadastra. */
async function agent() {
  const user = await getPaymentUser()
  return user?.isAgent ? user : null
}
const denied = () => NextResponse.json({ error: 'Só a equipe de pagamentos usa os centros de custo.' }, { status: 403 })

/** Busca pelo nome (?q=). Sem busca, devolve os primeiros em ordem alfabética. */
export async function GET(req: Request) {
  if (!(await agent())) return denied()
  const q = cleanLine(new URL(req.url).searchParams.get('q'), PAYMENT_LIMITS.costCenter)
  const items = await prisma.paymentCostCenter.findMany({
    where: q ? { name: { contains: q, mode: 'insensitive' } } : {},
    orderBy: { name: 'asc' },
    take: 20,
    select: { id: true, name: true },
  })
  // O nome digitado já existe? Evita oferecer um cadastro repetido.
  const exact = q ? await prisma.paymentCostCenter.findUnique({ where: { key: costCenterKey(q) }, select: { id: true, name: true } }) : null
  return NextResponse.json({ items, exact })
}

/** Cadastra um centro de custo novo. Se o nome já existir, devolve o cadastro existente. */
export async function POST(req: Request) {
  const user = await agent()
  if (!user) return denied()
  const body = await req.json().catch(() => null)
  const name = cleanLine(body?.name, PAYMENT_LIMITS.costCenter)
  if (name.length < 2) return NextResponse.json({ error: 'Informe o nome do centro de custo.' }, { status: 400 })
  if (name.length > PAYMENT_LIMITS.costCenter) return NextResponse.json({ error: `O nome pode ter até ${PAYMENT_LIMITS.costCenter} caracteres.` }, { status: 400 })

  const key = costCenterKey(name)
  const existing = await prisma.paymentCostCenter.findUnique({ where: { key }, select: { id: true, name: true } })
  if (existing) return NextResponse.json({ ...existing, existed: true })
  try {
    const created = await prisma.paymentCostCenter.create({
      data: { name, key, createdById: user.id, createdByName: user.name },
      select: { id: true, name: true },
    })
    await audit(user.id, 'CREATE_PAYMENT_COST_CENTER', 'payment_cost_center', created.id, { name })
    return NextResponse.json({ ...created, existed: false }, { status: 201 })
  } catch (e: any) {
    // Duas pessoas cadastrando o mesmo nome ao mesmo tempo: fica o primeiro.
    if (e?.code === 'P2002') {
      const again = await prisma.paymentCostCenter.findUnique({ where: { key }, select: { id: true, name: true } })
      if (again) return NextResponse.json({ ...again, existed: true })
    }
    throw e
  }
}
