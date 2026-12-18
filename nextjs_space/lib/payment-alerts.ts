import { after } from 'next/server'
import { prisma } from '@/lib/db'
import { registeredEmail } from '@/lib/company-email'
import { mailSettings, sendMail } from '@/lib/ticket-mail'
import { formatAmount } from '@/lib/payments'

/**
 * Avisos dos pedidos de pagamento: sininho (como nos chamados) e e-mail para o
 * endereço cadastrado de cada pessoa. Nenhum aviso desfaz ou interrompe a operação.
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

async function mailUsers(userIds: number[], payment: Payment, heading: string, body: string) {
  const settings = mailSettings()
  if (!settings || !userIds.length) return
  const users = await prisma.user.findMany({ where: { id: { in: userIds }, isActive: true }, select: { email: true } })
  const subject = `[Pagamento #${payment.id}] ${describe(payment)}`
  for (const to of new Set(users.map((u) => registeredEmail(u.email)).filter((e): e is string => !!e))) {
    try {
      await sendMail(settings, {
        to, subject, heading, body,
        link: { path: `/pagamentos/${payment.id}`, label: 'Ver o pedido' },
        footer: 'Mensagem automática: acompanhe pelo DocFlows.',
      })
    } catch (e: any) {
      console.error('PAYMENT_MAIL', payment.id, e?.message)
    }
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

/** Movimento do solicitante (pedido novo, resposta, arquivo, cancelamento): avisa a equipe de pagamentos. */
export async function notifyAgents(payment: Payment, actor: Actor, title: string, mail?: { heading: string; body: string }) {
  try {
    const ids = await agentIds(actor.id)
    await createAlerts(payment.id, ids, title)
    // O e-mail sai depois da resposta, para não atrasar a tela.
    if (mail) after(() => mailUsers(ids, payment, mail.heading, mail.body))
  } catch (e: any) {
    console.error('PAYMENT_NOTIFY', payment.id, e?.message)
  }
}

/** Retorno da equipe: avisa quem abriu o pedido, menos quando foi ele mesmo. */
export async function notifyRequester(payment: Payment, actor: Actor, title: string, mail?: { heading: string; body: string }) {
  if (payment.requesterId === actor.id) return
  try {
    await createAlerts(payment.id, [payment.requesterId], title)
    if (mail) after(() => mailUsers([payment.requesterId], payment, mail.heading, mail.body))
  } catch (e: any) {
    console.error('PAYMENT_NOTIFY', payment.id, e?.message)
  }
}
