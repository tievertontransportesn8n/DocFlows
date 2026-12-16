export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { ensureLocalUser, listPeople } from '@/lib/people-directory'
import { parseId } from '@/lib/ticket-service'
import { plain } from '@/lib/tickets'

/** Solicitantes do HESK, com o vínculo atual e uma sugestão quando o nome ou o e-mail é inequívoco. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const [{ people, warning }, requesters] = await Promise.all([
    listPeople(),
    prisma.legacyRequester.findMany({
      select: { id: true, name: true, email: true, user: { select: { name: true, username: true } }, _count: { select: { tickets: true } } },
    }),
  ])
  const index = new Map<string, Set<string>>()
  const add = (key: string, username: string) => { if (key) index.set(key, (index.get(key) ?? new Set()).add(username)) }
  for (const p of people) {
    add(`n:${plain(p.name)}`, p.username)
    add(`n:${plain(p.username)}`, p.username)
    if (p.email) add(`e:${p.email}`, p.username)
  }
  const only = (key: string) => { const s = index.get(key); return s?.size === 1 ? [...s][0] : null }
  const firstName = (v: string) => plain(v).split(/[ .]/)[0]
  const nameOf = new Map(people.map((p) => [p.username, p.name]))

  const suggest = (r: { name: string; email: string }) => {
    const byName = only(`n:${plain(r.name)}`)
    if (byName) return byName
    // E-mails são divididos entre pessoas: só vale se o primeiro nome também bater.
    const byEmail = r.email ? only(`e:${r.email}`) : null
    return byEmail && firstName(nameOf.get(byEmail) ?? '') === firstName(r.name) ? byEmail : null
  }
  return NextResponse.json({
    warning,
    people: people.map(({ username, name }) => ({ username, name })),
    requesters: requesters
      .map((r) => ({ id: r.id, name: r.name, email: r.email, tickets: r._count.tickets, user: r.user, suggestion: r.user ? null : suggest(r) }))
      .sort((a, b) => b.tickets - a.tickets),
  })
}

/** Vincula (ou desvincula, com username nulo) solicitantes a um usuário, junto com os chamados deles. */
export async function PATCH(req: Request) {
  const admin = await getCurrentUser()
  if (!admin?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  const body = await req.json().catch(() => null)
  const ids: number[] = Array.isArray(body?.ids) ? body.ids.map(parseId).filter((v: number | null): v is number => v !== null) : []
  if (!ids.length || ids.length > 500 || (body.username !== null && typeof body.username !== 'string')) {
    return NextResponse.json({ error: 'Seleção inválida.' }, { status: 400 })
  }
  try {
    const target = body.username === null ? null : await ensureLocalUser(body.username, admin.id)
    const userId = target?.id ?? null
    const [, tickets] = await prisma.$transaction([
      prisma.legacyRequester.updateMany({ where: { id: { in: ids } }, data: { userId } }),
      prisma.ticket.updateMany({ where: { legacyRequesterId: { in: ids } }, data: { requesterId: userId } }),
    ])
    const names = (await prisma.legacyRequester.findMany({ where: { id: { in: ids } }, select: { name: true } })).map((r) => r.name)
    await audit(admin.id, 'LINK_TICKETS', 'user', userId, {
      name: names.join(', ').slice(0, 200),
      details: target ? `${tickets.count} chamado(s) vinculados a ${target.name}` : `Vínculo removido de ${tickets.count} chamado(s)`,
    })
    return NextResponse.json({ tickets: tickets.count, name: target?.name ?? null })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Não foi possível vincular.' }, { status: 400 })
  }
}
