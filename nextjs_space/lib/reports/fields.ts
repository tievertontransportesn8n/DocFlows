/** Mapeamento das colunas do SQL de um relatório (rótulo, tipo e visibilidade). Usado no servidor e no navegador. */

export const FIELD_TYPES = {
  text: 'Texto',
  number: 'Número inteiro',
  decimal: 'Número com 2 casas',
  percent: 'Percentual',
  date: 'Data',
  datetime: 'Data e hora',
} as const

export type FieldType = keyof typeof FIELD_TYPES

export type ReportField = { column: string; label: string; type: FieldType; visible: boolean }

export const isFieldType = (v: unknown): v is FieldType => typeof v === 'string' && v in FIELD_TYPES

export function humanizeColumn(column: string): string {
  const clean = column.replace(/_/g, ' ').trim()
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

function guessType(column: string, sample: unknown): FieldType {
  const c = column.toLowerCase()
  if (/(^|_)(perc|percentual|pct)|%/.test(c)) return 'percent'
  if (/(^|_)(data|dt|date)(_|$)|_em$|_at$/.test(c)) return 'date'
  if (typeof sample === 'number') return Number.isInteger(sample) ? 'number' : 'decimal'
  if (typeof sample === 'string' && /^-?\d+\.\d+$/.test(sample)) return 'decimal'
  return 'text'
}

/** Junta o mapeamento salvo com as colunas que a consulta devolve hoje: colunas novas entram com valores padrão. */
export function mergeFields(saved: unknown, columns: string[], sampleRow?: Record<string, unknown>): ReportField[] {
  const known = new Map<string, ReportField>()
  if (Array.isArray(saved)) {
    for (const f of saved as Partial<ReportField>[]) {
      if (typeof f?.column === 'string') {
        known.set(f.column, {
          column: f.column,
          label: String(f.label ?? '').slice(0, 80) || humanizeColumn(f.column),
          type: isFieldType(f.type) ? f.type : 'text',
          visible: f.visible !== false,
        })
      }
    }
  }
  return columns.map((column) => known.get(column) ?? {
    column,
    label: humanizeColumn(column),
    type: guessType(column, sampleRow?.[column]),
    visible: !/password|senha|hash|token|secret/i.test(column),
  })
}

const nf = (digits: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const INT = nf(0)
const DEC = nf(2)

/** Texto exibido na tabela para o valor de uma célula. */
export function formatCell(value: unknown, type: FieldType): string {
  if (value === null || value === undefined || value === '') return ''
  if (type === 'text') return typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (type === 'date' || type === 'datetime') {
    const d = new Date(String(value))
    if (Number.isNaN(d.getTime())) return String(value)
    return type === 'date'
      ? String(value).slice(0, 10).split('-').reverse().join('/')
      : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  }
  const n = Number(value)
  if (!Number.isFinite(n)) return String(value)
  if (type === 'number') return INT.format(n)
  if (type === 'percent') return `${DEC.format(n)}%`
  return DEC.format(n)
}

export const isNumericType = (type: FieldType) => type === 'number' || type === 'decimal' || type === 'percent'
