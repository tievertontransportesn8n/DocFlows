/**
 * Busca do menu lateral: procura nos títulos, nos subtítulos (resumo) e nas seções
 * (## e ###) dos documentos. Não diferencia maiúsculas nem acentos.
 */

/** Minúsculas e sem acento, para "migracao" achar "Migração". */
export const foldText = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim()

/** Texto puro de um título em markdown: sem **, _, `, ~ e com [texto](link) virando texto. */
function plain(text: string) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`~]/g, '')
    .replace(/\s+#+\s*$/, '')
    .trim()
}

/** Seções do documento (#, ## e ###), fora dos blocos de código, na ordem em que aparecem. */
export function docSections(markdown: string): string[] {
  const out: string[] = []
  let fence: string | null = null
  for (const line of (markdown ?? '').split(/\r?\n/)) {
    const f = line.match(/^\s*(```|~~~)/)
    if (f) { fence = fence === f[1] ? null : fence ?? f[1]; continue }
    if (fence) continue
    const h = line.match(/^\s{0,3}#{1,3}\s+(.+)$/)
    if (h) { const t = plain(h[1]); if (t) out.push(t) }
  }
  return out
}

export type DocHit = {
  id: number
  title: string
  slug: string
  category: string
  summary: string | null
  /** O texto bate com o título ou com o subtítulo (resumo). */
  titleHit: boolean
  /** Seções cujo título contém o texto. */
  sections: string[]
}

export function matchDoc(
  doc: { id: number; title: string; slug: string; category: string; summary: string | null; content: string },
  query: string,
  maxSections = 5,
): DocHit | null {
  const q = foldText(query)
  if (!q) return null
  const titleHit = foldText(doc.title).includes(q) || foldText(doc.summary ?? '').includes(q)
  const sections = Array.from(new Set(docSections(doc.content).filter((s) => foldText(s).includes(q)))).slice(0, maxSections)
  if (!titleHit && sections.length === 0) return null
  return { id: doc.id, title: doc.title, slug: doc.slug, category: doc.category, summary: doc.summary, titleHit, sections }
}
