export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { listChanges } from '@/lib/audit'
import { cleanOptionName, parseId } from '@/lib/ticket-service'

const denied = () => NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const nameTaken = (categoryId: number, name: string, exceptId = 0) =>
  prisma.ticketSubject.findFirst({ where: { categoryId, name: { equals: name, mode: 'insensitive' }, id: { not: exceptId } }, select: { id: true } })

/** Cria um assunto dentro de uma categoria. */
export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return denied()
  const body = await req.json().catch(() => null)
  const name = cleanOptionName(body?.name)
  if (!name) return fail('Informe o nome do assunto.')
  const category = await prisma.ticketCategory.findUnique({ where: { id: parseId(body.categoryId) ?? 0 } })
  if (!category) return fail('Categoria não encontrada.', 404)
  if (await nameTaken(category.id, name)) return fail('Esse assunto já existe nesta categoria.', 409)
  const created = await prisma.ticketSubject.create({ data: { name, categoryId: category.id } })
  await audit(user.id, 'CREATE_TICKET_SUBJECT', 'ticket_subject', created.id, { name: `${category.name} · ${name}` })
  return NextResponse.json(created, { status: 201 })
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return denied()
  const body = await req.json().catch(() => null)
  const before = await prisma.ticketSubject.findUnique({ where: { id: parseId(body?.id) ?? 0 }, include: { category: true } })
  if (!before) return fail('Assunto não encontrado.', 404)
  const name = body.name === undefined ? before.name : cleanOptionName(body.name)
  if (!name) return fail('Informe o nome do assunto.')
  if (await nameTaken(before.categoryId, name, before.id)) return fail('Esse assunto já existe nesta categoria.', 409)
  const updated = await prisma.ticketSubject.update({
    where: { id: before.id },
    data: { name, ...(typeof body.isActive === 'boolean' ? { isActive: body.isActive } : {}) },
  })
  await audit(user.id, 'UPDATE_TICKET_SUBJECT', 'ticket_subject', updated.id, {
    name: `${before.category.name} · ${updated.name}`,
    changes: listChanges([['Nome', before.name, updated.name], ['Ativo', before.isActive, updated.isActive]]),
  })
  return NextResponse.json(updated)
}
