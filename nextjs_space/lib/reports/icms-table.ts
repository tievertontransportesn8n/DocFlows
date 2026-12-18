/**
 * Alíquota de ICMS esperada por UF de origem e destino (interestadual e interna).
 * Tabela fornecida pela empresa, escrita de forma compacta:
 *  - mesma UF: alíquota interna;
 *  - origens abaixo: 7% para as demais UFs, exceto as listadas em TWELVE (12%);
 *  - demais origens: 12% para qualquer outra UF.
 */
const INTERNAL: Record<string, number> = {
  AC: 17, AL: 19, AM: 18, AP: 18, BA: 20, CE: 17, DF: 20, ES: 12, GO: 19, MA: 22, MG: 18, MS: 17, MT: 22, PA: 19,
  PB: 20, PE: 20, PI: 21, PR: 19, RJ: 22, RN: 20, RO: 19, RR: 20, RS: 17, SC: 17, SE: 19, SP: 12, TO: 20,
}

const TWELVE: Record<string, string[]> = {
  ES: ['MG', 'PR', 'RJ', 'RS', 'SC', 'SP'],
  MG: ['ES', 'PR', 'RJ', 'RS', 'SC', 'SP'],
  PR: ['MG', 'RJ', 'RS', 'SC', 'SP'],
  RJ: ['ES', 'MG', 'PR', 'RS', 'SC', 'SP'],
  RS: ['ES', 'MG', 'PR', 'RJ', 'SC', 'SP'],
  SC: ['MG', 'PR', 'RJ', 'RS', 'SP'],
  SP: ['ES', 'MG', 'PR', 'RJ', 'RS', 'SC'],
}

/** UF no começo de textos como "MT/CUIABA". */
export function extractUF(place: unknown): string {
  const match = String(place ?? '').trim().match(/^([A-Za-z]{2})\b/)
  return match ? match[1].toUpperCase() : ''
}

export function expectedIcmsPerc(origin: unknown, destination: unknown): number | null {
  const from = extractUF(origin)
  const to = extractUF(destination)
  if (!from || !to || !(from in INTERNAL) || !(to in INTERNAL)) return null
  if (from === to) return INTERNAL[from]
  return from in TWELVE ? (TWELVE[from].includes(to) ? 12 : 7) : 12
}
