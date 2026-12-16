export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { findTicket, getTicketUser, parseId } from '@/lib/ticket-service'
import { CLOSED_STATUS, fileType, MAX_FILE_MB, MAX_FILES } from '@/lib/tickets'

const MAX_PER_TICKET = 50

/** Anexa um arquivo ao chamado ou a uma mensagem do próprio usuário. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getTicketUser()
  if (!user) return NextResponse.json({ error: 'Sem acesso aos chamados.' }, { status: 403 })
  const ticket = await findTicket(user, (await params).id)
  if (!ticket) return NextResponse.json({ error: 'Chamado não encontrado.' }, { status: 404 })
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

  const maxBytes = MAX_FILE_MB * 1024 * 1024
  // Recusa antes de carregar o corpo na memória; a folga cobre o envelope do formulário.
  const length = Number(req.headers.get('content-length'))
  if (!length || length > maxBytes + 64 * 1024) return fail(`Cada arquivo pode ter até ${MAX_FILE_MB} MB.`, 413)

  const form = await req.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File) || file.size === 0) return fail('Arquivo inválido.')
  if (file.size > maxBytes) return fail(`Cada arquivo pode ter até ${MAX_FILE_MB} MB.`, 413)
  const mimeType = fileType(file.name)
  if (!mimeType) return fail(`O tipo do arquivo "${file.name.slice(0, 80)}" não é aceito.`)

  let messageId: number | null = null
  if (form!.get('messageId')) {
    const message = await prisma.ticketMessage.findFirst({
      where: { id: parseId(form!.get('messageId')) ?? 0, ticketId: ticket.id, authorId: user.id, kind: { in: ['REPLY', 'NOTE'] } },
    })
    if (!message) return fail('Mensagem inválida.')
    messageId = message.id
  } else if (ticket.requesterId !== user.id) {
    return fail('Anexe o arquivo a uma resposta.')
  } else if (ticket.status === CLOSED_STATUS) {
    return fail('Este chamado já foi resolvido e não recebe novos arquivos.', 409)
  }

  const [inTarget, inTicket] = await Promise.all([
    prisma.ticketAttachment.count({ where: { ticketId: ticket.id, messageId } }),
    prisma.ticketAttachment.count({ where: { ticketId: ticket.id } }),
  ])
  if (inTarget >= MAX_FILES || inTicket >= MAX_PER_TICKET) return fail(`Limite de ${MAX_FILES} arquivos por envio atingido.`)

  const saved = await prisma.ticketAttachment.create({
    data: {
      ticketId: ticket.id, messageId, mimeType, size: file.size,
      name: file.name.replace(/[\u0000-\u001f\\/]/g, '_').slice(-200),
      data: new Uint8Array(await file.arrayBuffer()),
    },
    select: { id: true, name: true, size: true, mimeType: true },
  })
  return NextResponse.json(saved, { status: 201 })
}
