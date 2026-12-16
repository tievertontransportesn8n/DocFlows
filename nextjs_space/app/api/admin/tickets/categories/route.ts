export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { listChanges } from '@/lib/audit'
import { cleanOptionName, parseId } from '@/lib/ticket-service'

const denied = () => NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const nameTaken = (name: string, exceptId = 0) =>
  prisma.ticketCategory.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, id: { not: exceptId } }, select: { id: true } })

/** Categorias com os seus assuntos. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return denied()
  const list = await prisma.ticketCategory.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true, name: true, internal: true, isActive: true, _count: { select: { tickets: true } },
      subjects: { orderBy: { name: 'asc' }, select: { id: true, name: true, isActive: true } },
    },
  })
  return NextResponse.json(list.map(({ _count, ...c }) => ({ ...c, tickets: _count.tickets })))
}

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return denied()
  const name = cleanOptionName((await req.json().catch(() => null))?.name)
  if (!name) return fail('Informe o nome da categoria.')
  if (await nameTaken(name)) return fail('Essa categoria já existe.', 409)
  const created = await prisma.ticketCategory.create({ data: { name } })
  await audit(user.id, 'CREATE_TICKET_CATEGORY', 'ticket_category', created.id, { name })
  return NextResponse.json(created, { status: 201 })
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return denied()
  const body = await req.json().catch(() => null)
  const before = await prisma.ticketCategory.findUnique({ where: { id: parseId(body?.id) ?? 0 } })
  if (!before) return fail('Categoria não encontrada.', 404)
  const name = body.name === undefined ? before.name : cleanOptionName(body.name)
  if (!name) return fail('Informe o nome da categoria.')
  if (await nameTaken(name, before.id)) return fail('Essa categoria já existe.', 409)
  const updated = await prisma.ticketCategory.update({
    where: { id: before.id },
    data: {
      name,
      ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}),
      ...(typeof body.internal === 'boolean' ? { internal: body.internal } : {}),
    },
  })
  await audit(user.id, 'UPDATE_TICKET_CATEGORY', 'ticket_category', updated.id, {
    name: updated.name,
    changes: listChanges([['Nome', before.name, updated.name], ['Ativa', before.isActive, updated.isActive], ['Uso interno', before.internal, updated.internal]]),
  })
  return NextResponse.json(updated)
}
