import type { Prisma } from '@prisma/client'
import { prisma } from '@/lib/db'
import { getSessionUser } from '@/lib/permissions'
import { canUseModule } from '@/lib/modules'
import { parseId } from '@/lib/ticket-service'
import { fileType, MAX_FILE_MB } from '@/lib/tickets'

export { parseId }

export type PaymentUser = { id: number; name: string; isAgent: boolean; isAdmin: boolean; sectorName: string | null }

/**
 * Usuário com acesso aos pagamentos. Todos podem abrir pedidos; só quem está em
 * payment_agents atende. Ser administrador não dá acesso aos pedidos dos outros.
 */
export async function getPaymentUser(): Promise<PaymentUser | null> {
  const u = await getSessionUser()
  if (!u || !canUseModule(u, 'PAGAMENTOS')) return null
  const id = Number(u.id)
  const agent = await prisma.paymentAgent.findFirst({ where: { userId: id, user: { isActive: true } }, select: { userId: true } })
  return { id, name: u.name ?? '', isAgent: !!agent, isAdmin: u.role === 'ADMIN', sectorName: u.sectorName }
}

/** Regra central: atendentes veem todos os pedidos; os demais, só os seus. */
export const visiblePayments = (user: PaymentUser): Prisma.PaymentRequestWhereInput =>
  user.isAgent ? {} : { requesterId: user.id }

export async function findPayment(user: PaymentUser, rawId: string) {
  const id = parseId(rawId)
  return id ? prisma.paymentRequest.findFirst({ where: { AND: [{ id }, visiblePayments(user)] } }) : null
}

export const cleanText = (v: unknown, max: number) =>
  (typeof v === 'string' ? v : '').replace(/\r\n/g, '\n').trim().slice(0, max + 1)
export const cleanLine = (v: unknown, max: number) =>
  (typeof v === 'string' ? v : '').replace(/\s+/g, ' ').trim().slice(0, max + 1)

/** Confere um arquivo enviado e devolve os dados para gravar, ou a mensagem de erro. */
export async function readUpload(file: unknown): Promise<{ name: string; mimeType: string; size: number; data: Uint8Array } | { error: string }> {
  if (!(file instanceof File) || file.size === 0) return { error: 'Arquivo inválido.' }
  if (file.size > MAX_FILE_MB * 1024 * 1024) return { error: `"${file.name.slice(0, 80)}" passa de ${MAX_FILE_MB} MB.` }
  const mimeType = fileType(file.name)
  if (!mimeType) return { error: `O tipo do arquivo "${file.name.slice(0, 80)}" não é aceito.` }
  return {
    name: file.name.replace(/[\u0000-\u001f\\/]/g, '_').slice(-200),
    mimeType,
    size: file.size,
    data: new Uint8Array(await file.arrayBuffer()),
  }
}
