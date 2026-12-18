export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { audit } from '@/lib/audit'
import { prisma } from '@/lib/db'
import { parseReport } from '@/lib/reports'
import { getCurrentUser } from '@/lib/screen-access'

type Ctx = { params: Promise<{ id: string }> }

async function target(ctx: Ctx) {
  const id = Number((await ctx.params).id)
  return Number.isSafeInteger(id) ? prisma.report.findUnique({ where: { id } }) : null
}

export async function PATCH(req: Request, ctx: Ctx) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const report = await target(ctx)
  if (!report) return NextResponse.json({ error: 'Relatório não encontrado.' }, { status: 404 })
  const parsed = await parseReport(await req.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const updated = await prisma.report.update({
    where: { id: report.id },
    data: { ...parsed.data, access: { deleteMany: {}, create: parsed.access } },
  })
  await audit(user.id, 'UPDATE_REPORT', 'report', report.id, { name: updated.name })
  return NextResponse.json(updated)
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const report = await target(ctx)
  if (!report) return NextResponse.json({ error: 'Relatório não encontrado.' }, { status: 404 })
  await prisma.report.delete({ where: { id: report.id } })
  await audit(user.id, 'DELETE_REPORT', 'report', report.id, { name: report.name })
  return NextResponse.json({ ok: true })
}
