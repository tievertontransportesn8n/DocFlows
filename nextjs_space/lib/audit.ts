import { headers } from 'next/headers'
import { prisma } from '@/lib/db'
import { LOG_ACTIONS, type LogChange, type LogMetadata } from '@/lib/audit-catalog'

/** IP e navegador da requisição atual (nulos fora de uma requisição). */
export async function requestInfo(): Promise<{ ip: string | null; userAgent: string | null }> {
  try {
    const h = await headers()
    const raw = h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || null
    const ip = raw === '::1' ? '127.0.0.1' : raw?.replace(/^::ffff:/, '') ?? null
    return { ip: ip?.slice(0, 64) ?? null, userAgent: h.get('user-agent')?.slice(0, 300) ?? null }
  } catch {
    return { ip: null, userAgent: null }
  }
}

type AuditOptions = { screen?: string; createdAt?: Date; ip?: string | null }

/** Registra uma ação no log do sistema sem quebrar o fluxo em caso de falha. */
export async function audit(
  userId: number | string | null,
  action: string,
  entityType: string,
  entityId: number | null,
  metadata?: LogMetadata,
  options: AuditOptions = {},
) {
  try {
    // A sessão guarda o id como texto; a coluna é numérica.
    const uid = userId === null ? null : Number(userId)
    await prisma.auditLog.create({
      data: {
        userId: Number.isInteger(uid) ? uid : null,
        action,
        entityType,
        entityId,
        screen: options.screen ?? LOG_ACTIONS[action]?.screen ?? null,
        metadata: metadata ? JSON.parse(JSON.stringify(metadata)) : undefined,
        ipAddress: options.ip !== undefined ? options.ip : (await requestInfo()).ip,
        ...(options.createdAt ? { createdAt: options.createdAt } : {}),
      },
    })
  } catch (e) {
    // auditoria nunca deve derrubar a requisição
    console.error('AUDIT_LOG', action, e)
  }
}

const show = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  return String(v).slice(0, 200)
}

/** Compara [rótulo, antes, depois] e devolve só o que mudou. */
export function listChanges(pairs: [string, unknown, unknown][]): LogChange[] {
  return pairs
    .map(([field, from, to]) => ({ field, from: show(from), to: show(to) }))
    .filter((c) => c.from !== c.to)
}
