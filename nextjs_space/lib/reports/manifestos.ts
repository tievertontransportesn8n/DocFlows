/** Relatório "Manifestos por representante": tipos e cálculos (usado no navegador). */
import { expectedIcmsPerc } from '@/lib/reports/icms-table'

/** Colunas que o SQL deste relatório precisa devolver (ver lib/reports/manifestos-sql.ts). */
export const MANIFESTOS_COLUMNS = [
  'numeroman', 'empman', 'dataman', 'placavei', 'nomemot', 'localoriman', 'localdesman', 'razsocrep', 'codrep',
  'peso', 'vlr_ctrc', 'vlr_frete', 'pedagio', 'resp_ped', 'tppropprv', 'custo_extra', 'mlic_percentual', 'lucro_lic_r',
  'valpisctr', 'valcofinsctr', 'icms_ajustado', 'valor_icms_retido', 'percicmsctr', 'observman', 'detalhes',
]

/** Diferença aceita entre a alíquota informada e a esperada, em pontos percentuais. */
export const ICMS_TOLERANCE = 0.1
/** Margem líquida igual ou abaixo deste valor é destacada. */
export const ML_ALERT = 2

export type CtrcDetail = {
  ctrc: string
  sender: string
  origin: string
  recipient: string
  destination: string
  goods: number
  total: number
  weight: number
  perTon: number
  pis: number
  cofins: number
  icms: number
  icmsPerc: number | null
  icmsExpected: number | null
  icmsAlert: boolean
}

export type Manifest = {
  key: string
  number: string
  company: string
  date: string
  plate: string
  tp: string
  driver: string
  origin: string
  destination: string
  repCode: number | null
  repName: string
  /** Chave do grupo: "código - nome" do representante. */
  repKey: string
  weight: number
  total: number
  perTonCompany: number
  freight: number
  perTonFreight: number
  toll: number
  tollResp: string
  extraCost: boolean
  profit: number
  margin: number
  ml: number
  netProfit: number
  pis: number
  cofins: number
  icms: number
  icmsPerc: number
  icmsExpected: number | null
  icmsAlert: boolean
  belowAverage: boolean
  inconsistent: boolean
  notes: string
  details: CtrcDetail[]
}

export type RepGroup = { key: string; code: number | null; name: string; manifests: Manifest[] }

export type Totals = {
  count: number
  weight: number
  total: number
  freight: number
  toll: number
  profit: number
  netProfit: number
  pis: number
  cofins: number
  icms: number
  margin: number
  ml: number
  perTonCompany: number
  perTonFreight: number
}

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
const text = (v: unknown) => String(v ?? '').trim()
const perTon = (value: number, weight: number) => (weight ? value / (weight / 1000) : 0)

function parseDetails(raw: unknown, fallbackOrigin: string, fallbackDestination: string): CtrcDetail[] {
  let list: unknown = raw
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw) } catch { list = [] }
  }
  if (!Array.isArray(list)) return []
  return list.map((d: Record<string, unknown>) => {
    const total = num(d.totctrc)
    const weight = num(d.pesoctr)
    const origin = text(d.localoriman) || fallbackOrigin
    const destination = text(d.localdesman) || fallbackDestination
    const withheld = num(d.valicmsretctr)
    const informed = d.percicmsctr == null || d.percicmsctr === '' ? null : num(d.percicmsctr)
    // ICMS retido: a alíquota é calculada sobre o valor do CTRC e não há conferência com a tabela
    const icmsExpected = withheld > 0 ? null : expectedIcmsPerc(origin, destination)
    const icmsPerc = withheld > 0 ? (total ? (withheld / total) * 100 : 0) : informed
    return {
      ctrc: text(d.numeroctr),
      sender: text(d.remetente),
      origin,
      recipient: text(d.destinatario),
      destination,
      goods: num(d.vlrmerctr),
      total,
      weight,
      perTon: perTon(total, weight),
      pis: num(d.valpisctr),
      cofins: num(d.valcofinsctr),
      icms: num(d.vlricmsctr),
      icmsPerc,
      icmsExpected,
      icmsAlert: withheld <= 0 && informed !== null && icmsExpected !== null && Math.abs(informed - icmsExpected) > ICMS_TOLERANCE,
    }
  })
}

function toManifest(r: Record<string, unknown>): Manifest {
  const weight = num(r.peso)
  const total = num(r.vlr_ctrc)
  const freight = num(r.vlr_frete)
  const profit = total - freight
  const origin = text(r.localoriman)
  const destination = text(r.localdesman)
  const withheld = num(r.valor_icms_retido)
  const informed = num(r.percicmsctr)
  const icmsExpected = withheld > 0 ? null : expectedIcmsPerc(origin, destination)
  const repCode = text(r.codrep) === '' ? null : num(r.codrep)

  return {
    key: `${text(r.empman)}-${text(r.numeroman)}`,
    number: text(r.numeroman),
    company: text(r.empman),
    date: text(r.dataman).slice(0, 10),
    plate: text(r.placavei),
    tp: text(r.tppropprv),
    driver: text(r.nomemot),
    origin,
    destination,
    repCode,
    repName: text(r.razsocrep) || 'SEM REPRESENTANTE',
    repKey: repCode !== null ? `${repCode} - ${text(r.razsocrep) || 'SEM REPRESENTANTE'}` : text(r.razsocrep) || 'SEM REPRESENTANTE',
    weight,
    total,
    perTonCompany: perTon(total, weight),
    freight,
    perTonFreight: perTon(freight, weight),
    toll: num(r.pedagio),
    tollResp: text(r.resp_ped),
    extraCost: text(r.custo_extra) !== '' && text(r.custo_extra) !== '0',
    profit,
    margin: total ? (profit / total) * 100 : 0,
    ml: num(r.mlic_percentual),
    netProfit: num(r.lucro_lic_r),
    pis: num(r.valpisctr),
    cofins: num(r.valcofinsctr),
    icms: num(r.icms_ajustado),
    icmsPerc: withheld > 0 ? (total ? (withheld / total) * 100 : 0) : informed,
    icmsExpected,
    icmsAlert: withheld <= 0 && icmsExpected !== null && Math.abs(informed - icmsExpected) > ICMS_TOLERANCE,
    belowAverage: false,
    inconsistent: false,
    notes: text(r.observman),
    details: parseDetails(r.detalhes, origin, destination),
  }
}

/** Agrupa por representante (menor código primeiro) e marca as margens abaixo da média de cada um. */
export function groupManifests(rows: Record<string, unknown>[]): RepGroup[] {
  const groups = new Map<string, RepGroup>()
  for (const row of rows) {
    const m = toManifest(row)
    const key = m.repKey
    if (!groups.has(key)) groups.set(key, { key, code: m.repCode, name: m.repName, manifests: [] })
    groups.get(key)!.manifests.push(m)
  }
  const list = [...groups.values()]
  for (const g of list) {
    const average = g.manifests.reduce((s, m) => s + m.margin, 0) / (g.manifests.length || 1)
    for (const m of g.manifests) {
      m.belowAverage = m.margin < average
      m.inconsistent = m.belowAverage || m.icmsAlert
    }
  }
  return list.sort((a, b) => (a.code === null ? 1 : b.code === null ? -1 : a.code - b.code) || a.key.localeCompare(b.key))
}

export function totalsOf(list: Manifest[]): Totals {
  const sum = (pick: (m: Manifest) => number) => list.reduce((s, m) => s + pick(m), 0)
  const weight = sum((m) => m.weight)
  const total = sum((m) => m.total)
  const freight = sum((m) => m.freight)
  const profit = sum((m) => m.profit)
  const netProfit = sum((m) => m.netProfit)
  return {
    count: list.length,
    weight, total, freight, profit, netProfit,
    toll: sum((m) => m.toll),
    pis: sum((m) => m.pis),
    cofins: sum((m) => m.cofins),
    icms: sum((m) => m.icms),
    margin: total ? (profit / total) * 100 : 0,
    ml: total ? (netProfit / total) * 100 : 0,
    perTonCompany: perTon(total, weight),
    perTonFreight: perTon(freight, weight),
  }
}

const nf = (digits: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const formats = { 0: nf(0), 1: nf(1), 2: nf(2) }
export const fmt = (value: number | null | undefined, digits: 0 | 1 | 2 = 2) => formats[digits].format(Number.isFinite(value as number) ? (value as number) : 0)
export const fmtPct = (value: number | null | undefined, digits: 0 | 1 | 2 = 1) => `${fmt(value, digits)}%`
export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${d}/${m}/${y}` : iso
}
