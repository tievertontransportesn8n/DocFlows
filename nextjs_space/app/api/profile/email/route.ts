export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit, listChanges } from '@/lib/audit'
import { registeredEmail, toCompanyEmail } from '@/lib/company-email'
import { getSessionUser } from '@/lib/permissions'

const denied = () => NextResponse.json({ error: 'Entre no DocFlows novamente.' }, { status: 401 })

export async function GET() {
  const user = await getSessionUser()
  if (!user) return denied()
  const row = await prisma.user.findUnique({ where: { id: Number(user.id) }, select: { email: true } })
  return NextResponse.json({ email: registeredEmail(row?.email) })
}

/** Cada pessoa cadastra o próprio e-mail. Gravado só no DocFlows, nunca no banco de origem. */
export async function PUT(req: Request) {
  const user = await getSessionUser()
  if (!user) return denied()
  const body = await req.json().catch(() => null)
  const email = toCompanyEmail(body?.email)
  if (!email) return NextResponse.json({ error: 'Confira o e-mail: escreva só a parte que vem antes do @.' }, { status: 400 })

  const id = Number(user.id)
  const before = await prisma.user.findUniqueOrThrow({ where: { id }, select: { email: true } })
  if (before.email !== email) {
    await prisma.user.update({ where: { id }, data: { email } })
    await audit(id, 'UPDATE_OWN_EMAIL', 'user', id, { name: user.name ?? undefined, changes: listChanges([['E-mail', before.email, email]]) })
  }
  return NextResponse.json({ email })
}
