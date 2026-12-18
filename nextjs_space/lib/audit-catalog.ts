import { CATEGORIES } from '@/lib/constants'

/** Catálogo dos logs: telas e ações conhecidas. Usado no servidor e na interface. */

export type ActionKind = 'access' | 'create' | 'update' | 'delete' | 'alert'

export const KIND_LABELS: Record<ActionKind, string> = {
  access: 'Acesso',
  create: 'Criação',
  update: 'Alteração',
  delete: 'Exclusão',
  alert: 'Falha de acesso',
}

export const docScreen = (category: string) => `docs:${category}`

export const LOG_SCREENS: { value: string; label: string }[] = [
  { value: 'acesso', label: 'Login e sessão' },
  { value: 'organograma', label: 'Organograma' },
  { value: 'chamados', label: 'Chamados' },
  { value: 'relatorios', label: 'Relatórios' },
  { value: 'pagamentos', label: 'Pagamentos' },
  { value: 'lembretes', label: 'Lembretes' },
  { value: 'kanban', label: 'Kanban' },
  { value: 'avisos', label: 'Central de Avisos' },
  ...CATEGORIES.map((c) => ({ value: docScreen(c.value), label: `Documentação · ${c.label}` })),
  { value: 'integracao', label: 'Integração' },
  { value: 'usuarios', label: 'Usuários' },
  { value: 'setores', label: 'Setores' },
  { value: 'novidades', label: 'Novidades' },
  { value: 'coordenacoes', label: 'Coordenações' },
  { value: 'logs', label: 'Logs do sistema' },
]

export const screenLabel = (value: string | null) =>
  LOG_SCREENS.find((s) => s.value === value)?.label ?? value ?? '—'

type ActionInfo = {
  label: string
  kind: ActionKind
  /** Tela padrão; documentos informam a tela pela categoria. */
  screen?: string
  /** Ação ocorre só no navegador (localStorage) e é informada pelo cliente. */
  client?: boolean
  /** Conteúdo pessoal: o nome do item nunca é gravado. */
  hideName?: boolean
}

export const LOG_ACTIONS: Record<string, ActionInfo> = {
  LOGIN: { label: 'Entrou no sistema', kind: 'access', screen: 'acesso' },
  LOGOUT: { label: 'Saiu do sistema', kind: 'access', screen: 'acesso' },
  SESSION_TIMEOUT: { label: 'Sessão encerrada sem logout', kind: 'access', screen: 'acesso' },
  SESSION_RESUME: { label: 'Voltou ao sistema', kind: 'access', screen: 'acesso' },
  LOGIN_FAILED: { label: 'Tentativa de login recusada', kind: 'alert', screen: 'acesso' },

  CREATE_DOCUMENT: { label: 'Criou documento', kind: 'create' },
  UPDATE_DOCUMENT: { label: 'Alterou documento', kind: 'update' },
  PUBLISH_DOCUMENT: { label: 'Publicou documento', kind: 'update' },
  ARCHIVE_DOCUMENT: { label: 'Arquivou documento', kind: 'update' },
  RESTORE_DOCUMENT: { label: 'Restaurou versão de documento', kind: 'update' },

  UPDATE_ORG_CHART: { label: 'Alterou posição no organograma', kind: 'update', screen: 'organograma' },

  CREATE_USER: { label: 'Criou usuário', kind: 'create', screen: 'usuarios' },
  SIGNUP: { label: 'Cadastrou-se no sistema', kind: 'create', screen: 'usuarios' },
  UPDATE_USER: { label: 'Alterou usuário', kind: 'update', screen: 'usuarios' },
  UPDATE_OWN_EMAIL: { label: 'Alterou o próprio e-mail', kind: 'update', screen: 'usuarios' },
  UPDATE_OWN_ANYDESK: { label: 'Alterou o próprio Anydesk', kind: 'update', screen: 'usuarios' },
  CREATE_USER_PERMISSION: { label: 'Definiu acesso de usuário', kind: 'create', screen: 'usuarios' },
  UPDATE_USER_PERMISSION: { label: 'Alterou acesso de usuário', kind: 'update', screen: 'usuarios' },
  CREATE_USER_FIELD: { label: 'Criou campo de usuários', kind: 'create', screen: 'usuarios' },
  UPDATE_FIELD: { label: 'Alterou campo de usuários', kind: 'update', screen: 'usuarios' },
  DELETE_FIELD: { label: 'Excluiu campo de usuários', kind: 'delete', screen: 'usuarios' },
  REORDER_USER_FIELDS: { label: 'Reordenou campos de usuários', kind: 'update', screen: 'usuarios' },
  UPDATE_USERS_DIRECTORY: { label: 'Alterou origem dos usuários', kind: 'update', screen: 'usuarios' },

  CREATE_SECTOR: { label: 'Criou setor', kind: 'create', screen: 'setores' },
  CREATE_COORDINATION: { label: 'Criou coordenação', kind: 'create', screen: 'coordenacoes' },

  CREATE_TICKET: { label: 'Abriu chamado', kind: 'create', screen: 'chamados' },
  REPLY_TICKET: { label: 'Respondeu chamado', kind: 'create', screen: 'chamados' },
  NOTE_TICKET: { label: 'Registrou nota interna', kind: 'create', screen: 'chamados' },
  UPDATE_TICKET: { label: 'Alterou chamado', kind: 'update', screen: 'chamados' },
  IMPORT_TICKETS: { label: 'Importou chamados', kind: 'create', screen: 'chamados' },
  LINK_TICKETS: { label: 'Vinculou chamados antigos', kind: 'update', screen: 'chamados' },
  UPDATE_TICKET_SETTINGS: { label: 'Alterou e-mail dos chamados', kind: 'update', screen: 'chamados' },
  CREATE_TICKET_CATEGORY: { label: 'Criou categoria de chamado', kind: 'create', screen: 'chamados' },
  CREATE_TICKET_SUBJECT: { label: 'Criou assunto de chamado', kind: 'create', screen: 'chamados' },
  UPDATE_TICKET_SUBJECT: { label: 'Alterou assunto de chamado', kind: 'update', screen: 'chamados' },
  UPDATE_TICKET_CATEGORY: { label: 'Alterou categoria de chamado', kind: 'update', screen: 'chamados' },

  CREATE_ANNOUNCEMENT: { label: 'Criou novidade', kind: 'create', screen: 'novidades' },
  UPDATE_ANNOUNCEMENT: { label: 'Alterou novidade', kind: 'update', screen: 'novidades' },
  DELETE_ANNOUNCEMENT: { label: 'Excluiu novidade', kind: 'delete', screen: 'novidades' },

  VIEW_REPORT: { label: 'Abriu relatório', kind: 'access', screen: 'relatorios' },
  CREATE_PAYMENT: { label: 'Abriu pedido de pagamento', kind: 'create', screen: 'pagamentos' },
  UPDATE_PAYMENT: { label: 'Alterou situação de pagamento', kind: 'update', screen: 'pagamentos' },
  COMMENT_PAYMENT: { label: 'Comentou pedido de pagamento', kind: 'create', screen: 'pagamentos' },
  ATTACH_PAYMENT: { label: 'Anexou arquivo a pagamento', kind: 'create', screen: 'pagamentos' },
  UPDATE_PAYMENT_AGENTS: { label: 'Alterou atendentes de pagamentos', kind: 'update', screen: 'pagamentos' },
  CREATE_PAYMENT_COST_CENTER: { label: 'Cadastrou centro de custo', kind: 'create', screen: 'pagamentos' },
  CREATE_REPORT: { label: 'Criou relatório', kind: 'create', screen: 'relatorios' },
  UPDATE_REPORT: { label: 'Alterou relatório ou liberação', kind: 'update', screen: 'relatorios' },
  DELETE_REPORT: { label: 'Excluiu relatório', kind: 'delete', screen: 'relatorios' },

  CREATE_DATASOURCE: { label: 'Criou conexão', kind: 'create', screen: 'integracao' },
  UPDATE_DATASOURCE: { label: 'Alterou conexão', kind: 'update', screen: 'integracao' },
  DELETE_DATASOURCE: { label: 'Excluiu conexão', kind: 'delete', screen: 'integracao' },
  TEST_DATASOURCE: { label: 'Testou conexão', kind: 'update', screen: 'integracao' },

  CREATE_NOTICE: { label: 'Enviou aviso', kind: 'create', screen: 'avisos' },
  CLOSE_NOTICE: { label: 'Encerrou aviso', kind: 'update', screen: 'avisos' },

  UPDATE_LOG_SETTINGS: { label: 'Alterou configurações dos logs', kind: 'update', screen: 'logs' },
  EXPORT_LOGS: { label: 'Exportou logs', kind: 'access', screen: 'logs' },

  KANBAN_CREATE_BOARD: { label: 'Criou quadro', kind: 'create', screen: 'kanban', client: true, hideName: true },
  KANBAN_RENAME_BOARD: { label: 'Renomeou quadro', kind: 'update', screen: 'kanban', client: true, hideName: true },
  KANBAN_DELETE_BOARD: { label: 'Excluiu quadro', kind: 'delete', screen: 'kanban', client: true, hideName: true },
  KANBAN_CREATE_LIST: { label: 'Criou lista', kind: 'create', screen: 'kanban', client: true, hideName: true },
  KANBAN_RENAME_LIST: { label: 'Renomeou lista', kind: 'update', screen: 'kanban', client: true, hideName: true },
  KANBAN_MOVE_LIST: { label: 'Moveu lista', kind: 'update', screen: 'kanban', client: true, hideName: true },
  KANBAN_DELETE_LIST: { label: 'Excluiu lista', kind: 'delete', screen: 'kanban', client: true, hideName: true },
  KANBAN_CREATE_CARD: { label: 'Criou tarefa', kind: 'create', screen: 'kanban', client: true, hideName: true },
  KANBAN_UPDATE_CARD: { label: 'Alterou tarefa', kind: 'update', screen: 'kanban', client: true, hideName: true },
  KANBAN_MOVE_CARD: { label: 'Moveu tarefa', kind: 'update', screen: 'kanban', client: true, hideName: true },
  KANBAN_DELETE_CARD: { label: 'Excluiu tarefa', kind: 'delete', screen: 'kanban', client: true, hideName: true },

  REMINDER_CREATE: { label: 'Criou lembrete', kind: 'create', screen: 'lembretes', client: true, hideName: true },
  REMINDER_UPDATE: { label: 'Alterou lembrete', kind: 'update', screen: 'lembretes', client: true, hideName: true },
  REMINDER_COMPLETE: { label: 'Concluiu lembrete', kind: 'update', screen: 'lembretes', client: true, hideName: true },
  REMINDER_SNOOZE: { label: 'Adiou lembrete', kind: 'update', screen: 'lembretes', client: true, hideName: true },
  REMINDER_DELETE: { label: 'Excluiu lembrete', kind: 'delete', screen: 'lembretes', client: true, hideName: true },
}

export type LogSettingsValues = {
  /** 0 = guardar para sempre */
  retentionDays: number
  sessionTimeoutMinutes: number
  recordKanban: boolean
  recordReminders: boolean
}

export const DEFAULT_LOG_SETTINGS: LogSettingsValues = {
  retentionDays: 7, sessionTimeoutMinutes: 15, recordKanban: true, recordReminders: true,
}

export const RETENTION_OPTIONS = [
  { value: 7, label: '1 semana' },
  { value: 15, label: '15 dias' },
  { value: 30, label: '30 dias' },
  { value: 90, label: '90 dias' },
  { value: 180, label: '180 dias' },
  { value: 365, label: '1 ano' },
  { value: 0, label: 'Sempre (não apagar)' },
]

export const retentionLabel = (days: number) => RETENTION_OPTIONS.find((o) => o.value === days)?.label ?? `${days} dias`

export const SESSION_TIMEOUT_OPTIONS = [5, 10, 15, 30, 60]

export type LogChange = { field: string; from: string | null; to: string | null }

export type LogMetadata = {
  /** Nome do item afetado */
  name?: string
  details?: string
  changes?: LogChange[]
  durationSeconds?: number
  [key: string]: unknown
}
