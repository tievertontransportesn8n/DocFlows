/** Regras e rótulos dos chamados. Usado no servidor e na interface. */

export type Tone = 'amber' | 'blue' | 'green' | 'purple' | 'gray' | 'red'
type Option = { value: string; label: string; tone: Tone; legacyId: number }

/** Mesmos status usados no HESK, para o histórico importado continuar fiel. */
export const TICKET_STATUSES: Option[] = [
  { value: 'NOVO', label: 'Novo', tone: 'amber', legacyId: 0 },
  { value: 'AGUARDANDO_ATENDIMENTO', label: 'Aguardando atendimento', tone: 'amber', legacyId: 1 },
  { value: 'EM_ANDAMENTO', label: 'Em andamento', tone: 'blue', legacyId: 4 },
  { value: 'RESPONDIDO', label: 'Respondido', tone: 'blue', legacyId: 2 },
  { value: 'EM_ESPERA', label: 'Em espera', tone: 'gray', legacyId: 5 },
  { value: 'CHAMADO_NEO', label: 'Chamado NEO', tone: 'purple', legacyId: 6 },
  { value: 'AGUARDANDO_APROVACAO', label: 'Aguardando aprovação', tone: 'purple', legacyId: 7 },
  { value: 'NOVA_VERSAO', label: 'Disponível na nova versão', tone: 'purple', legacyId: 8 },
  { value: 'DESENVOLVIMENTO', label: 'Desenvolvimentos', tone: 'purple', legacyId: 9 },
  { value: 'EM_ORCAMENTO', label: 'Em orçamento', tone: 'purple', legacyId: 11 },
  { value: 'COMPRA_REALIZADA', label: 'Compra realizada', tone: 'purple', legacyId: 10 },
  { value: 'RESOLVIDO', label: 'Resolvido', tone: 'green', legacyId: 3 },
]
export const CLOSED_STATUS = 'RESOLVIDO'
/** Situações em que a próxima ação é da equipe. */
export const WAITING_STAFF = ['NOVO', 'AGUARDANDO_ATENDIMENTO']

export const TICKET_PRIORITIES: Option[] = [
  { value: 'CRITICA', label: 'Crítica', tone: 'red', legacyId: 0 },
  { value: 'ALTA', label: 'Alta', tone: 'amber', legacyId: 1 },
  { value: 'MEDIA', label: 'Média', tone: 'blue', legacyId: 2 },
  { value: 'BAIXA', label: 'Baixa', tone: 'gray', legacyId: 3 },
]

const find = (list: Option[], value: string): Option =>
  list.find((o) => o.value === value) ?? { value, label: value, tone: 'gray', legacyId: -1 }
export const statusInfo = (value: string) => find(TICKET_STATUSES, value)
export const priorityInfo = (value: string) => find(TICKET_PRIORITIES, value)

/** Setores oferecidos na conversa, além dos cadastrados no DocFlows. */
export const TICKET_SECTORS = [
  'Acerto de Contas', 'Comercial', 'Direção', 'Expedição', 'Faturamento', 'Filiais', 'Financeiro', 'Fiscal',
  'Frota', 'Logística', 'Manutenção', 'Marketing', 'Qualidade', 'RH', 'TI',
]

/** O impacto informado define a prioridade inicial. Nem ele nem a prioridade aparecem para o solicitante. */
export const IMPACT_OPTIONS = [
  { label: 'Parou meu trabalho', priority: 'ALTA' },
  { label: 'Atrapalha, mas consigo trabalhar', priority: 'MEDIA' },
  { label: 'Pode esperar', priority: 'BAIXA' },
]
export const impactPriority = (impact: unknown) => IMPACT_OPTIONS.find((o) => o.label === impact)?.priority ?? 'MEDIA'

export const LIMITS = { title: 150, description: 10000, message: 10000, note: 50000, sector: 80, anydesk: 60 }
export const MAX_FILE_MB = 10
export const MAX_FILES = 5

/** Extensão → tipo. Só o que está aqui pode ser anexado. */
export const FILE_TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  pdf: 'application/pdf', txt: 'text/plain', log: 'text/plain', csv: 'text/csv', xml: 'application/xml',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  zip: 'application/zip', mp4: 'video/mp4',
}
export function fileType(name: string): string | null {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  return Object.keys(FILE_TYPES).includes(ext) ? FILE_TYPES[ext] : null
}

/** Um único endereço, sem lista nem quebras de linha. */
export const isEmail = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(v)

/** Texto sem acentos e em minúsculas, para comparação. */
export const plain = (v: unknown) =>
  String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** A primeira regra que casar vence; o nome deve existir nas categorias cadastradas. */
const CATEGORY_HINTS: [RegExp, string][] = [
  [/impressora|imprim|toner|scanner|cartucho/, 'Impressoras'],
  [/\bvpn\b/, 'Acessos VPN'],
  [/e-?mail|outlook|office 365|caixa de entrada/, 'Email - Office 365'],
  [/power ?bi|dashboard|\bbi\b/, 'BI'],
  [/heron/, 'Software Heron'],
  [/certificado/, 'Instalação de Certificado'],
  [/\bneo\b|ct-?e\b|mdf-?e\b|romaneio/, 'Software Neo'],
  [/telefone|ramal|celular|headset/, 'Telefonia'],
  [/admissao|novo funcionario|nova funcionaria|novo colaborador/, 'Admissão de Funcionario'],
  [/demissao|desligamento|desligad[oa] da empresa/, 'Demissão de Funcionário'],
  [/compra|orcamento/, 'Compras'],
  [/internet|wi-?fi|\bsite\b|navegador|sem rede/, 'Navegação na Internet'],
  [/instalar|instalacao/, 'Instalações Diversas'],
  [/computador|notebook|monitor|teclado|mouse|nao liga|\bpc\b/, 'Hardware'],
]
export function guessCategory<T extends { name: string }>(text: string, categories: T[]): T | null {
  const source = plain(text)
  for (const [pattern, name] of CATEGORY_HINTS) {
    if (!pattern.test(source)) continue
    const found = categories.find((c) => plain(c.name) === plain(name))
    if (found) return found
  }
  return null
}

/** "Pessoal", "equipe" etc. só são saudação quando seguidos de pontuação: "Pessoal do fiscal…" faz parte do relato. */
const GREETING = /^(?:(?:bom dia|boa tarde|boa noite|ol[áa]|oi|opa|prezad[oa]s?|car[oa]s|tudo bem|por favor|por gentileza)(?!\p{L})[\s,.!?;:-]*|(?:pessoal|gente|equipe|ti)\s*[,.!?;:\n]+\s*)/iu
const SUMMARY_LENGTH = 220
function stripGreeting(value: string): string {
  let text = value.trim()
  while (GREETING.test(text)) text = text.replace(GREETING, '')
  return text || value.trim()
}

/** Encurta o relato: tira a saudação e mantém as primeiras frases. */
export function summarize(problem: string): string {
  const sentences = stripGreeting(problem).split(/\n+|(?<=[.!?])\s+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)
  let short = ''
  for (const sentence of sentences) {
    const next = short ? `${short}${/[.!?:;,]$/.test(short) ? '' : '.'} ${sentence}` : sentence
    if (next.length > SUMMARY_LENGTH) break
    short = next
  }
  if (!short) short = `${sentences[0].slice(0, SUMMARY_LENGTH).replace(/\s+\S*$/, '')}…`
  short = short.charAt(0).toUpperCase() + short.slice(1)
  if (!/[.!?…]$/.test(short)) short += '.'
  return short
}
