/** Regras e rótulos dos pedidos de pagamento. Usado no servidor e na interface. */

import { isEmail, type Tone } from '@/lib/tickets'

type Option = { value: string; label: string }

export const PAYMENT_METHODS: Option[] = [
  { value: 'PIX', label: 'PIX' },
  { value: 'BOLETO', label: 'Boleto' },
]

export const PAYMENT_STATUSES: (Option & { tone: Tone; final: boolean })[] = [
  { value: 'EM_ANALISE', label: 'Em análise', tone: 'amber', final: false },
  { value: 'AGUARDANDO_INFO', label: 'Aguardando informações', tone: 'purple', final: false },
  { value: 'AGENDADO', label: 'Agendado', tone: 'blue', final: false },
  { value: 'PAGO', label: 'Pago', tone: 'green', final: true },
  { value: 'RECUSADO', label: 'Recusado', tone: 'red', final: true },
  { value: 'CANCELADO', label: 'Cancelado', tone: 'gray', final: true },
]
export const START_STATUS = 'EM_ANALISE'
/** Só o solicitante cancela, e só enquanto o pedido não foi agendado. */
export const CANCELLED_STATUS = 'CANCELADO'
export const CANCELLABLE = ['EM_ANALISE', 'AGUARDANDO_INFO']
/** Situações que pedem um motivo ao serem escolhidas. */
export const NEEDS_REASON = ['AGUARDANDO_INFO', 'RECUSADO']

export const paymentStatusInfo = (value: string) =>
  PAYMENT_STATUSES.find((s) => s.value === value) ?? { value, label: value, tone: 'gray' as Tone, final: false }
export const isFinal = (status: string) => paymentStatusInfo(status).final

export const PIX_KEY_TYPES: Option[] = [
  { value: 'CPF', label: 'CPF' },
  { value: 'CNPJ', label: 'CNPJ' },
  { value: 'EMAIL', label: 'E-mail' },
  { value: 'TELEFONE', label: 'Telefone' },
  { value: 'ALEATORIA', label: 'Chave aleatória' },
]
export const pixKeyTypeLabel = (value: string | null) => PIX_KEY_TYPES.find((t) => t.value === value)?.label ?? value ?? ''

export const ATTACHMENT_KINDS: Option[] = [
  { value: 'BOLETO', label: 'Boleto' },
  { value: 'NOTA', label: 'Nota fiscal' },
  { value: 'COMPROVANTE', label: 'Comprovante' },
  { value: 'OUTRO', label: 'Outro' },
]
export const attachmentKindLabel = (value: string) => ATTACHMENT_KINDS.find((k) => k.value === value)?.label ?? value

export const PAYMENT_LIMITS = { payee: 150, notes: 2000, authorizedBy: 150, comment: 5000, maxAmount: 999_999_999.99, costCenter: 120 }

/** Chave do centro de custo: "Frota  Joinville" e "frota joinville" são o mesmo cadastro. */
export const costCenterKey = (name: string) => name.replace(/\s+/g, ' ').trim().toLocaleLowerCase('pt-BR')
export const PAYMENT_MAX_FILES = 5

const digits = (v: string) => v.replace(/\D/g, '')

function validCpf(cpf: string) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false
  const check = (len: number) => {
    let sum = 0
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i)
    return ((sum * 10) % 11) % 10
  }
  return check(9) === Number(cpf[9]) && check(10) === Number(cpf[10])
}

function validCnpj(cnpj: string) {
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1+$/.test(cnpj)) return false
  const check = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    const sum = weights.reduce((acc, w, i) => acc + Number(cnpj[i]) * w, 0)
    const rest = sum % 11
    return rest < 2 ? 0 : 11 - rest
  }
  return check(12) === Number(cnpj[12]) && check(13) === Number(cnpj[13])
}

/**
 * Identifica o tipo da chave PIX pelo que foi digitado e confere o formato.
 * 11 dígitos podem ser CPF ou celular: vale CPF quando os dígitos verificadores
 * batem; para forçar telefone, digite com DDD entre parênteses ou com +55.
 */
export function detectPixKey(raw: string): { type: string; key: string } | { error: string } {
  const value = raw.trim()
  if (!value) return { error: 'Informe a chave PIX.' }
  if (value.includes('@')) return isEmail(value) ? { type: 'EMAIL', key: value.toLowerCase() } : { error: 'O e-mail informado não é válido.' }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return { type: 'ALEATORIA', key: value.toLowerCase() }
  if (/[^\d\s().\/+-]/.test(value)) return { error: 'Não reconhecemos esta chave. Use CPF, CNPJ, e-mail, telefone ou chave aleatória.' }

  const d = digits(value)
  const phone = (n: string) => ({ type: 'TELEFONE', key: `+55${n}` })
  const looksLikePhone = /^\+|\(/.test(value)
  if (looksLikePhone) {
    const n = d.replace(/^55(?=\d{10,11}$)/, '')
    return /^\d{10,11}$/.test(n) ? phone(n) : { error: 'Informe o telefone com DDD.' }
  }
  if (d.length === 14) return validCnpj(d) ? { type: 'CNPJ', key: d } : { error: 'O CNPJ informado não é válido.' }
  if (d.length === 11) {
    if (validCpf(d)) return { type: 'CPF', key: d }
    if (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(value)) return { error: 'O CPF informado não é válido.' }
    if (d[2] === '9') return phone(d)
    return { error: 'Não é um CPF válido nem um celular com DDD.' }
  }
  if (d.length === 10) return phone(d)
  if (d.length === 13 && d.startsWith('55')) return phone(d.slice(2))
  return { error: 'Não reconhecemos esta chave. Use CPF, CNPJ, e-mail, telefone ou chave aleatória.' }
}

/** Chave com a pontuação de costume, para leitura. */
export function formatPixKey(type: string | null, key: string | null) {
  if (!key) return ''
  if (type === 'CPF' && key.length === 11) return key.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  if (type === 'CNPJ' && key.length === 14) return key.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  if (type === 'TELEFONE') {
    const d = key.replace(/^\+55/, '')
    return d.length === 11 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3')
  }
  return key
}

/** "1.234,56", "1234.56" ou "1234" → 1234.56. Nulo quando não é um valor válido. */
export function parseAmount(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null
  let text = String(raw ?? '').replace(/[R$\s]/g, '')
  if (!text) return null
  if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  return Math.round(Number(text) * 100) / 100
}

export const formatAmount = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** Nome completo: ao menos nome e sobrenome. */
export const isFullName = (v: string) => v.trim().split(/\s+/).filter((p) => p.length >= 2).length >= 2
