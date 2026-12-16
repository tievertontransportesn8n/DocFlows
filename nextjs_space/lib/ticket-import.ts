import { audit } from '@/lib/audit'
import { prisma } from '@/lib/db'
import { describeQueryError, openReadOnly, type DataSourceConfig } from '@/lib/external-db'
import { importHesk } from '@/lib/hesk-import'

export class ImportRunningError extends Error {
  constructor() { super('Já existe uma importação em andamento.') }
}

// No globalThis: cada rota pode carregar a própria cópia deste módulo.
const state = globalThis as unknown as { ticketImportRunning?: boolean }

/** Copia os chamados do HESK para o DocFlows e registra o resultado. A origem é apenas lida. */
export async function runTicketImport(userId: number, cfg: DataSourceConfig) {
  if (state.ticketImportRunning) throw new ImportRunningError()
  state.ticketImportRunning = true
  try {
    const result = await importHesk(cfg).catch((e) => { throw describeQueryError(e, cfg) })
    const info = `${result.created} novo(s), ${result.updated} atualizado(s), ${result.messages} mensagem(ns)`
    const settings = { lastImportAt: new Date(), lastImportInfo: info }
    await prisma.ticketSettings.upsert({ where: { id: 1 }, update: settings, create: { id: 1, ...settings } })
    await audit(userId, 'IMPORT_TICKETS', 'ticket', null, { name: 'Chamados do HESK', details: info })
    return { ...result, ...settings }
  } finally {
    state.ticketImportRunning = false
  }
}

/** Reconhece o banco do HESK pelas colunas que a importação usa, sem depender do nome da conexão. */
async function isHesk(cfg: DataSourceConfig): Promise<boolean> {
  if (cfg.type !== 'mysql') return false
  const conn = await openReadOnly(cfg)
  try {
    const { rows } = await conn.query(`SELECT count(*) AS total FROM information_schema.columns
      WHERE table_schema = database() AND (
        (table_name = 'tickets' AND column_name IN ('trackid', 'u_name', 'lastchange', 'custom7'))
        OR (table_name = 'replies' AND column_name = 'replyto')
        OR (table_name = 'notes' AND column_name = 'ticket'))`)
    return Number(rows[0]?.total) === 6
  } finally {
    await conn.close()
  }
}

type TestResult = { ok: boolean; message: string }

/**
 * Depois de uma conexão bem-sucedida, importa os chamados se o banco for o do HESK.
 * Devolve o resultado do teste com o da importação junto, para mostrar na tela.
 */
export async function importAfterTest<T extends TestResult>(userId: number, cfg: DataSourceConfig, test: T): Promise<T> {
  if (!test.ok) return test
  try {
    if (!(await isHesk(cfg))) return test
    const { lastImportInfo } = await runTicketImport(userId, cfg)
    return { ...test, message: `${test.message} Chamados importados: ${lastImportInfo}.` }
  } catch (e: any) {
    if (e instanceof ImportRunningError) return { ...test, message: `${test.message} ${e.message}` }
    console.error('HESK_IMPORT', e?.message)
    return { ...test, ok: false, message: `${test.message} Mas a importação dos chamados falhou: ${String(e?.message ?? '').slice(0, 300)}` }
  }
}
