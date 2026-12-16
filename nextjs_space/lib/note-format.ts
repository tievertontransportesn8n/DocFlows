/**
 * Notas dos chamados: separa texto de SQL/código e indenta o que for código.
 * O resultado é guardado com blocos ``` para a tela saber onde está o código.
 */

export type NoteMode = 'auto' | 'text' | 'sql' | 'code'
export type NoteBlock = { type: 'text' | 'sql' | 'code'; text: string }

const FENCE = /^```(\w*)[ \t]*\n([\s\S]*?)\n```[ \t]*$/gm

/** Lê uma nota já guardada. */
export function parseNote(body: string): NoteBlock[] {
  const blocks: NoteBlock[] = []
  const addText = (text: string) => { if (text.trim()) blocks.push({ type: 'text', text: text.replace(/^\s*\n|\s+$/g, '') }) }
  let last = 0
  for (const m of body.matchAll(FENCE)) {
    addText(body.slice(last, m.index))
    blocks.push({ type: m[1].toLowerCase() === 'sql' ? 'sql' : 'code', text: m[2] })
    last = m.index + m[0].length
  }
  addText(body.slice(last))
  return blocks
}

const SQL_START = /^\s*(?:select\s[\s\S]*?\bfrom\b|select\s[^\n]*;|insert\s+into\s|update\s+[\w."`[\]]+(?:\s+(?:as\s+)?\w+)?\s+set\s|delete\s+from\s|with\s+(?:recursive\s+)?\w+\s*(?:\([^)]*\)\s*)?as\s*\(|create\s+(?:or\s+replace\s+)?(?:unique\s+|temp(?:orary)?\s+|materialized\s+)?(?:table|view|index|function|procedure|trigger|sequence|database|schema|user|role)\s|alter\s+(?:table|view|user|role|sequence|database)\s|drop\s+(?:table|view|index|function|procedure|trigger|sequence)\s|truncate\s+(?:table\s+)?\w+\s*;|merge\s+into\s)/i
/** Parágrafo que continua a consulta anterior. */
const SQL_CONTINUES = /^\s*(?:from|where|and|or|(?:left|right|inner|full|cross)\s+(?:outer\s+)?join|join|on|group\s+by|order\s+by|having|limit|union|values|set|returning|--|\/\*|\))/i
const CODE_LINE = /[{}[\];]\s*$|=>|^\s*(?:function|const|let|var|if\s*\(|else\b|for\s*\(|while\s*\(|return\b|def \w+\(|class \w+|import\s|from \w+ import|public\s|private\s|<\?php|#include|\$\w+\s*=|<\/?\w+[^>]*>)/

const isJson = (text: string) => {
  if (!/^\s*[[{]/.test(text)) return false
  try { JSON.parse(text); return true } catch { return false }
}
function looksLikeCode(text: string): boolean {
  if (isJson(text)) return true
  if (/^\s*<[\w?!][\s\S]*>\s*$/.test(text)) return true
  const lines = text.split('\n').filter((l) => l.trim())
  const hits = lines.filter((l) => CODE_LINE.test(l)).length
  return lines.length > 1 ? hits >= 2 && hits / lines.length >= 0.5 : /[{;]\s*\}?\s*$/.test(text) && /[=({]/.test(text) && hits === 1
}

/** Separa a frase de introdução ("Rodar: select …") do SQL que vem depois dela. */
function splitIntro(paragraph: string): string[] {
  const lines = paragraph.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const rest = lines.slice(i).join('\n')
    if (SQL_START.test(rest) && /^\s*(?:select|insert|update|delete|with|create|alter|drop|truncate|merge)\b/i.test(lines[i])) {
      return i ? [lines.slice(0, i).join('\n'), rest] : [rest]
    }
    const colon = /^(.{0,120}?:)\s+(?=(?:select|insert|update|delete|with|create|alter|drop|merge)\s)/i.exec(lines[i])
    if (colon && SQL_START.test(rest.slice(colon[0].length))) return [[...lines.slice(0, i), colon[1]].join('\n'), rest.slice(colon[0].length)]
  }
  return [paragraph]
}

/** Texto logo depois do ";" final volta a ser texto. */
function splitAfterSql(sql: string): [string, string] {
  const lines = sql.split('\n')
  for (let i = 0; i < lines.length - 1; i++) {
    if (!/;\s*(?:--.*)?$/.test(lines[i])) continue
    const rest = lines.slice(i + 1).join('\n')
    if (/\$\$|\bbegin\b/i.test(sql) || SQL_START.test(rest) || /^\s*(?:--|\/\*|commit|rollback|begin|end)/i.test(rest)) continue
    return [lines.slice(0, i + 1).join('\n'), rest]
  }
  return [sql, '']
}

/** Parágrafos do texto, mantendo inteira a consulta escrita com linhas em branco no meio. */
function paragraphs(text: string): string[] {
  const list: string[] = []
  for (const p of text.split(/\n(?:[ \t]*\n)+/)) {
    const last = list[list.length - 1]
    if (last && /^\s*(?:select|insert|update|delete|with)\s/i.test(last) && !/;\s*$/.test(last) && SQL_CONTINUES.test(p)) list[list.length - 1] = `${last}\n\n${p}`
    else list.push(p)
  }
  return list
}

function detect(text: string): NoteBlock[] {
  const blocks: NoteBlock[] = []
  const push = (type: NoteBlock['type'], value: string) => {
    if (!value.trim()) return
    const last = blocks[blocks.length - 1]
    if (last?.type === type) last.text += `\n\n${value}`
    else blocks.push({ type, text: value })
  }
  if (isJson(text)) return [{ type: 'code', text }]
  for (const paragraph of paragraphs(text)) {
    const last = blocks[blocks.length - 1]
    if (last?.type === 'sql' && !/;\s*$/.test(last.text) && SQL_CONTINUES.test(paragraph)) { push('sql', paragraph); continue }
    const open = last?.type === 'code' ? (last.text.match(/[{[(]/g)?.length ?? 0) - (last.text.match(/[}\])]/g)?.length ?? 0) : 0
    if (open > 0) { push('code', paragraph); continue }
    const parts = splitIntro(paragraph)
    const tail = parts[parts.length - 1]
    if (!SQL_START.test(tail)) { push(looksLikeCode(paragraph) ? 'code' : 'text', paragraph); continue }
    if (parts.length > 1) push('text', parts[0])
    const [sql, rest] = splitAfterSql(tail)
    push('sql', sql)
    push('text', rest)
  }
  return blocks
}

const squash = (s: string) => s.replace(/\s+/g, '')

/** Indenta o SQL. Só muda espaços e quebras de linha; o que não for entendido fica como está. */
export async function formatSql(sql: string): Promise<string> {
  const { format } = await import('sql-formatter')
  for (const language of ['postgresql', 'mysql', 'transactsql', 'plsql'] as const) {
    try {
      const result = format(sql, {
        language, tabWidth: 2, keywordCase: 'preserve', linesBetweenQueries: 1,
        paramTypes: { named: language === 'transactsql' ? [] : [':'], custom: [{ regex: String.raw`\$\{[^}]*\}|\{\{[^}]*\}\}` }] },
      })
      if (squash(result) === squash(sql)) return result
    } catch { /* tenta o próximo dialeto */ }
  }
  return sql
}

/** Reindenta pelas chaves. Linguagens em que o espaço tem significado não são alteradas. */
export function formatCode(code: string): string {
  if (isJson(code)) {
    const pretty = JSON.stringify(JSON.parse(code), null, 2)
    // Números longos perderiam precisão: nesse caso fica o original.
    if (squash(pretty) === squash(code)) return pretty
  }
  const multiline = /"""|'''|<<<?['"]?\w|(`[^`]*\n[^`]*`)/.test(code)
  if (multiline || !/[{[(]\s*(?:\/\/.*)?$/m.test(code) || /^\s*<[\w?!]/.test(code) || /^\s*(?:def|class|if|for|while|with)\b.*:\s*(?:#.*)?$/m.test(code)) return code

  let depth = 0
  let comment = false
  const out = code.split('\n').map((raw) => {
    const line = raw.trim()
    if (!line) return ''
    if (comment) { if (line.includes('*/')) comment = false; return raw.trimEnd() }
    const bare = line
      .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, '')
      .replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '')
    if (bare.includes('/*')) comment = true
    const closers = /^[}\])]+/.exec(bare)?.[0].length ?? 0
    const opened = bare.match(/[{[(]/g)?.length ?? 0
    const closed = bare.match(/[}\])]/g)?.length ?? 0
    // Vários fechamentos na mesma linha, como "})", contam um recuo só.
    const level = Math.max(0, depth - (closers ? 1 : 0))
    const net = opened - closed
    depth = Math.max(0, depth + Math.sign(net))
    return '  '.repeat(level) + line
  })
  return out.join('\n')
}

/** Prepara a nota para ser guardada. `mode` corrige a detecção automática. */
export async function formatNote(raw: string, mode: NoteMode = 'auto'): Promise<string> {
  const text = raw.replace(/\r\n?/g, '\n').replace(/^(?:[ \t]*\n)+|\s+$/g, '')
  if (!text || mode === 'text') return text
  // Blocos ``` escritos à mão são respeitados.
  const source = parseNote(text).flatMap((b): NoteBlock[] =>
    b.type !== 'text' ? [b] : mode === 'auto' ? detect(b.text) : [{ type: mode, text: b.text }])
  const parts = await Promise.all(source.map(async (b) => {
    if (b.type === 'text') return b.text
    return `\`\`\`${b.type === 'sql' ? 'sql' : ''}\n${b.type === 'sql' ? await formatSql(b.text) : formatCode(b.text)}\n\`\`\``
  }))
  return parts.join('\n\n')
}
