import { prisma } from '@/lib/db'
import { formatAmount } from '@/lib/payments'

/**
 * Avisos dos pedidos de pagamento no sininho, como nos chamados. Não há aviso por e-mail.
 * Nenhum aviso desfaz ou interrompe a operação.
 */

type Payment = { id: number; requesterId: number; method: string; payee: string | null; amount: unknown }
type Actor = { id: number; name: string }

/** Um aviso não lido por pessoa e pedido: o novo substitui o anterior e volta a tocar. */
async function createAlerts(paymentId: number, userIds: number[], title: string) {
  if (!userIds.length) return
  try {
    await prisma.$transaction([
      prisma.paymentAlert.deleteMany({ where: { paymentId, userId: { in: userIds }, readAt: null } }),
      prisma.paymentAlert.createMany({ data: userIds.map((userId) => ({ paymentId, userId, title })) }),
    ])
  } catch (e: any) {
    console.error('PAYMENT_ALERT', paymentId, e?.message)
  }
}

/** "PIX · Fulano · R$ 100,00" */
export const describe = (p: Payment) =>
  [p.method === 'BOLETO' ? 'Boleto' : 'PIX', p.payee, formatAmount(Number(p.amount))].filter(Boolean).join(' · ')

/** Atendentes ativos, menos quem fez a ação. */
async function agentIds(exceptId: number) {
  const agents = await prisma.paymentAgent.findMany({ where: { user: { isActive: true } }, select: { userId: true } }).catch(() => [])
  return agents.map((a) => a.userId).filter((id) => id !== exceptId)
}

/**
 * Qualquer mudança no pedido (novo, situação, cancelamento, comentário, anexo) avisa todos os
 * envolvidos: quem abriu o pedido e toda a equipe de pagamentos, menos quem fez a mudança.
 */
export async function notifyPayment(payment: Payment, actor: Actor, title: string) {
  try {
    const ids = [...new Set([...(await agentIds(actor.id)), payment.requesterId])].filter((id) => id !== actor.id)
    await createAlerts(payment.id, ids, title)
  } catch (e: any) {
    console.error('PAYMENT_NOTIFY', payment.id, e?.message)
  }
}
