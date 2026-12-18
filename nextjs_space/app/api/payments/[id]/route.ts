export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { audit, listChanges } from '@/lib/audit'
import { cleanText, findPayment, getPaymentUser, parseId } from '@/lib/payment-service'
import { notifyPayment } from '@/lib/payment-alerts'
import { CANCELLABLE, CANCELLED_STATUS, isFinal, NEEDS_REASON, PAYMENT_LIMITS, PAYMENT_STATUSES, paymentStatusInfo } from '@/lib/payments'

const denied = () => NextResponse.json({ error: 'Sem acesso aos pagamentos.' }, { status: 403 })
const notFound = () => NextResponse.json({ error: 'Pedido não encontrado.' }, { status: 404 })

/** Dados do pedido, histórico e lista de arquivos (sem o conteúdo). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getPaymentUser()
  if (!user) return denied()
  const found = await findPayment(user, (await params).id)
  if (!found) return notFound()

  const [events, attachments, costCenter] = await Promise.all([
    prisma.paymentEvent.findMany({
      where: { paymentId: found.id },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, kind: true, status: true, body: true, authorName: true, fromAgent: true, createdAt: true },
    }),
    prisma.paymentAttachment.findMany({
      where: { paymentId: found.id },
      orderBy: { id: 'asc' },
      select: { id: true, kind: true, name: true, size: true, mimeType: true, uploadedByName: true, createdAt: true },
    }),
    found.costCenterId ? prisma.paymentCostCenter.findUnique({ where: { id: found.costCenterId }, select: { id: true, name: true } }) : null,
  ])
  const isRequester = found.requesterId === user.id
  return NextResponse.json({
    ...found,
    amount: Number(found.amount),
    isAgent: user.isAgent,
    isRequester,
    canCancel: isRequester && CANCELLABLE.includes(found.status),
    canComment: user.isAgent || (isRequester && !isFinal(found.status)),
    costCenter,
    events,
    attachments,
  })
}

/**
 * action = status ou costCenter (só atendentes), comment (atendente ou solicitante com o pedido em aberto)
 * ou cancel (solicitante, antes de o pedido ser agendado).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getPaymentUser()
  if (!user) return denied()
  const payment = await findPayment(user, (await params).id)
  if (!payment) return notFound()
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })

  const body = await req.json().catch(() => null)
  const comment = cleanText(body?.comment, PAYMENT_LIMITS.comment)
  if (comment.length > PAYMENT_LIMITS.comment) return fail(`O comentário pode ter até ${PAYMENT_LIMITS.comment} caracteres.`)
  const isRequester = payment.requesterId === user.id
  const event = { paymentId: payment.id, authorId: user.id, authorName: user.name, fromAgent: user.isAgent }

  if (body?.action === 'status') {
    if (!user.isAgent) return fail('Só a equipe de pagamentos muda a situação.', 403)
    const status = String(body.status ?? '')
    if (!PAYMENT_STATUSES.some((s) => s.value === status) || status === CANCELLED_STATUS) return fail('Situação inválida.')
    if (status === payment.status) return fail('O pedido já está nesta situação.')
    if (NEEDS_REASON.includes(status) && comment.length < 3) return fail(`Explique o motivo para "${paymentStatusInfo(status).label}".`)
    await prisma.$transaction([
      prisma.paymentRequest.update({
        where: { id: payment.id },
        data: { status, handlerId: user.id, handlerName: user.name, finishedAt: isFinal(status) ? new Date() : null },
      }),
      prisma.paymentEvent.create({ data: { ...event, kind: 'STATUS', status, body: comment || null } }),
    ])
    const label = paymentStatusInfo(status).label
    await notifyPayment(payment, user, `Pagamento #${payment.id}: ${label} (por ${user.name})`)
    await audit(user.id, 'UPDATE_PAYMENT', 'payment', payment.id, {
      name: `#${payment.id}`,
      changes: listChanges([['Situação', paymentStatusInfo(payment.status).label, label]]),
    })
    return NextResponse.json({ ok: true })
  }

  if (body?.action === 'cancel') {
    if (!isRequester) return fail('Só quem abriu o pedido pode cancelá-lo.', 403)
    if (!CANCELLABLE.includes(payment.status)) return fail('Este pedido já está com a equipe e não pode mais ser cancelado.', 409)
    await prisma.$transaction([
      prisma.paymentRequest.update({ where: { id: payment.id }, data: { status: CANCELLED_STATUS, finishedAt: new Date() } }),
      prisma.paymentEvent.create({ data: { ...event, kind: 'STATUS', status: CANCELLED_STATUS, body: comment || null } }),
    ])
    await notifyPayment(payment, user, `Pedido de pagamento #${payment.id} cancelado por ${user.name}`)
    await audit(user.id, 'UPDATE_PAYMENT', 'payment', payment.id, {
      name: `#${payment.id}`,
      changes: listChanges([['Situação', paymentStatusInfo(payment.status).label, paymentStatusInfo(CANCELLED_STATUS).label]]),
    })
    return NextResponse.json({ ok: true })
  }

  if (body?.action === 'costCenter') {
    if (!user.isAgent) return fail('Só a equipe de pagamentos atribui o centro de custo.', 403)
    const costCenterId = body.costCenterId === null ? null : parseId(body.costCenterId)
    if (body.costCenterId !== null && !costCenterId) return fail('Escolha o centro de custo.')
    const next = costCenterId ? await prisma.paymentCostCenter.findUnique({ where: { id: costCenterId }, select: { id: true, name: true } }) : null
    if (costCenterId && !next) return fail('Centro de custo não encontrado.', 404)
    if ((next?.id ?? null) === payment.costCenterId) return NextResponse.json({ ok: true })
    const previous = payment.costCenterId
      ? await prisma.paymentCostCenter.findUnique({ where: { id: payment.costCenterId }, select: { name: true } })
      : null
    await prisma.$transaction([
      prisma.paymentRequest.update({ where: { id: payment.id }, data: { costCenterId: next?.id ?? null } }),
      prisma.paymentEvent.create({ data: { ...event, kind: 'COSTCENTER', body: next?.name ?? null } }),
    ])
    await notifyPayment(payment, user, next
      ? `Pagamento #${payment.id}: centro de custo ${next.name} (por ${user.name})`
      : `Pagamento #${payment.id}: centro de custo removido (por ${user.name})`)
    await audit(user.id, 'UPDATE_PAYMENT', 'payment', payment.id, {
      name: `#${payment.id}`,
      changes: listChanges([['Centro de custo', previous?.name ?? null, next?.name ?? null]]),
    })
    return NextResponse.json({ ok: true })
  }

  if (body?.action === 'comment') {
    if (!user.isAgent && isFinal(payment.status)) return fail('Este pedido foi finalizado e não recebe novos comentários.', 409)
    if (comment.length < 1) return fail('Escreva o comentário.')
    // Quando a equipe pediu informações, a resposta do solicitante devolve o pedido para análise.
    const backToReview = !user.isAgent && payment.status === 'AGUARDANDO_INFO'
    await prisma.$transaction([
      prisma.paymentEvent.create({ data: { ...event, kind: 'COMMENT', body: comment } }),
      prisma.paymentRequest.update({ where: { id: payment.id }, data: backToReview ? { status: 'EM_ANALISE' } : { updatedAt: new Date() } }),
      ...(backToReview ? [prisma.paymentEvent.create({ data: { ...event, kind: 'STATUS', status: 'EM_ANALISE' } })] : []),
    ])
    await notifyPayment(payment, user, `${user.name} comentou o pagamento #${payment.id}`)
    await audit(user.id, 'COMMENT_PAYMENT', 'payment', payment.id, { name: `#${payment.id}` })
    return NextResponse.json({ ok: true })
  }

  return fail('Ação inválida.')
}
