import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { openReadOnly, type DataSourceConfig } from '@/lib/external-db'
import { CLOSED_STATUS, TICKET_PRIORITIES, TICKET_STATUSES } from '@/lib/tickets'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

/** O HESK guarda HTML simples; aqui tudo vira texto puro. */
export function htmlToText(html: unknown): string {
  return String(html ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>\n?/gi, '\n')
    .replace(/<\/(p|div|li|tr)>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => {
      if (name) return ENTITIES[name.toLowerCase()] ?? all
      const code = dec ? Number(dec) : parseInt(hex, 16)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    })
    .replace(/\u0000/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Anexos no HESK: "id#nome,id#nome,". Só os nomes são trazidos; os arquivos ficam no servidor dele. */
const fileNames = (v: unknown) =>
  String(v ?? '').split(',').map((part) => htmlToText(part.split('#')[1])).filter(Boolean)

/** Datas do HESK são gravadas no horário de Brasília. */
function toDate(v: unknown): Date | null {
  const s = String(v ?? '')
  if (!/^\d{4}-\d{2}-\d{2} /.test(s) || s.startsWith('0000')) return null
  const d = new Date(`${s.slice(0, 19).replace(' ', 'T')}-03:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

async function inChunks<T>(rows: T[], insert: (part: T[]) => Promise<{ count: number }>): Promise<number> {
  let total = 0
  for (let i = 0; i < rows.length; i += 1000) total += (await insert(rows.slice(i, i + 1000))).count
  return total
}

async function readSource(cfg: DataSourceConfig) {
  const source = await openReadOnly(cfg)
  try {
    const rows = async (sql: string) => (await source.query(sql)).rows
    return {
      categories: await rows('SELECT id, name, type FROM categories'),
      staff: await rows('SELECT id, name FROM users'),
      tickets: await rows(`SELECT id, trackid, u_name, u_email, category, priority, subject, message, dt, lastchange,
        closedat, status, owner, attachments, custom1, custom2, custom6, custom7 FROM tickets ORDER BY id`),
      replies: await rows('SELECT id, replyto, message, dt, attachments, staffid FROM replies ORDER BY id'),
      notes: await rows('SELECT id, ticket, who, dt, message, attachments FROM notes ORDER BY id'),
    }
  } finally {
    await source.close()
  }
}

export type ImportResult = { created: number; updated: number; messages: number; requesters: number }

/**
 * Copia os chamados do HESK para o DocFlows. Só lê a origem e pode ser repetida:
 * traz o que é novo e atualiza os chamados ainda não alterados aqui.
 * Não envia e-mails.
 */
export async function importHesk(cfg: DataSourceConfig): Promise<ImportResult> {
  const source = await readSource(cfg)
  const staff = new Map(source.staff.map((s) => [Number(s.id), htmlToText(s.name)]))
  const statusOf = new Map(TICKET_STATUSES.map((s) => [s.legacyId, s.value]))
  const priorityOf = new Map(TICKET_PRIORITIES.map((p) => [p.legacyId, p.value]))

  for (const c of source.categories) {
    const legacyId = Number(c.id)
    const name = htmlToText(c.name).slice(0, 120)
    const known = await prisma.ticketCategory.findFirst({ where: { OR: [{ legacyId }, { name }] } })
    if (!known) await prisma.ticketCategory.create({ data: { legacyId, name, internal: String(c.type) === '1' } })
    else if (known.legacyId === null) await prisma.ticketCategory.update({ where: { id: known.id }, data: { legacyId } })
  }
  const categoryOf = new Map(
    (await prisma.ticketCategory.findMany({ where: { legacyId: { not: null } } })).map((c) => [c.legacyId!, c.id]),
  )

  // Vários setores dividem o mesmo e-mail: a pessoa é identificada por nome + e-mail.
  const personOf = (t: Record<string, any>) => ({
    name: htmlToText(t.u_name).replace(/\s+/g, ' ').slice(0, 255) || 'Sem nome',
    email: String(t.u_email ?? '').trim().toLowerCase().slice(0, 255),
  })
  const keyOf = (p: { name: string; email: string }) => `${p.email}\n${p.name}`
  const people = new Map(source.tickets.map(personOf).map((p) => [keyOf(p), p]))
  const { count: requesters } = await prisma.legacyRequester.createMany({ data: [...people.values()], skipDuplicates: true })
  const requesterOf = new Map((await prisma.legacyRequester.findMany()).map((r) => [keyOf(r), r]))

  const existing = new Map((await prisma.ticket.findMany({ where: { legacyId: { not: null } } })).map((t) => [t.legacyId!, t]))
  const toCreate: Prisma.TicketCreateManyInput[] = []
  let updated = 0

  for (const t of source.tickets) {
    const createdAt = toDate(t.dt) ?? new Date()
    const status = statusOf.get(Number(t.status)) ?? 'EM_ANDAMENTO'
    const lastActivityAt = toDate(t.lastchange) ?? createdAt
    const state = {
      status,
      priority: priorityOf.get(Number(t.priority)) ?? 'MEDIA',
      categoryId: categoryOf.get(Number(t.category)) ?? null,
      assigneeName: staff.get(Number(t.owner)) ?? null,
      lastActivityAt,
      closedAt: status === CLOSED_STATUS ? toDate(t.closedat) ?? lastActivityAt : null,
    }

    const known = existing.get(Number(t.id))
    if (known) {
      const changed = (Object.keys(state) as (keyof typeof state)[])
        .some((k) => known[k]?.valueOf() !== state[k]?.valueOf())
      // A condição evita sobrescrever um atendimento feito durante a importação.
      if (changed) updated += (await prisma.ticket.updateMany({ where: { id: known.id, localChangedAt: null }, data: state })).count
      continue
    }

    const person = personOf(t)
    const requester = requesterOf.get(keyOf(person))
    const screenPath = htmlToText(t.custom6)
    const company = htmlToText(t.custom7)
    toCreate.push({
      ...state,
      legacyId: Number(t.id),
      legacyCode: String(t.trackid).slice(0, 20),
      title: htmlToText(t.subject).slice(0, 255) || '(sem título)',
      description: [htmlToText(t.message), screenPath && `Caminho da tela: ${screenPath}`, company && `Empresa: ${company}`].filter(Boolean).join('\n\n'),
      sectorName: htmlToText(t.custom2).split('\n').filter(Boolean).join(', ').slice(0, 200) || null,
      requesterName: person.name,
      contactEmail: person.email || null,
      anydesk: htmlToText(t.custom1).slice(0, 255) || null,
      legacyRequesterId: requester?.id ?? null,
      requesterId: requester?.userId ?? null,
      legacyFiles: fileNames(t.attachments),
      createdAt,
    })
  }
  const created = await inChunks(toCreate, (data) => prisma.ticket.createMany({ data, skipDuplicates: true }))

  const ticketOf = new Map(
    (await prisma.ticket.findMany({ where: { legacyId: { not: null } }, select: { id: true, legacyId: true, requesterName: true } }))
      .map((t) => [t.legacyId!, t]),
  )
  const toMessage = (kind: 'REPLY' | 'NOTE', row: Record<string, any>, legacyTicket: unknown, staffId: unknown): Prisma.TicketMessageCreateManyInput[] => {
    const ticket = ticketOf.get(Number(legacyTicket))
    if (!ticket) return []
    const fromStaff = kind === 'NOTE' || Number(staffId) > 0
    return [{
      ticketId: ticket.id,
      kind,
      legacyId: Number(row.id),
      fromStaff,
      authorName: fromStaff ? staff.get(Number(staffId)) ?? 'Equipe de TI' : ticket.requesterName,
      body: htmlToText(row.message),
      legacyFiles: fileNames(row.attachments),
      createdAt: toDate(row.dt) ?? new Date(),
    }]
  }
  const messages = await inChunks(
    [
      ...source.replies.flatMap((r) => toMessage('REPLY', r, r.replyto, r.staffid)),
      ...source.notes.flatMap((n) => toMessage('NOTE', n, n.ticket, n.who)),
    ],
    (data) => prisma.ticketMessage.createMany({ data, skipDuplicates: true }),
  )

  return { created, updated, messages, requesters }
}
