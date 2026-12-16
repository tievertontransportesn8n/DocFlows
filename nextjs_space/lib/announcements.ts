/** Regras das novidades da página inicial compartilhadas entre servidor e interface. */

export type AnnouncementKind = 'BANNER' | 'CARD' | 'LISTA'

export const KINDS: { value: AnnouncementKind; label: string; description: string }[] = [
  { value: 'BANNER', label: 'Imagem do carrossel', description: 'Só imagem, no topo da página' },
  { value: 'CARD', label: 'Card de notícia', description: 'À direita, leva a uma página ao clicar' },
  { value: 'LISTA', label: 'Novidade em texto', description: 'À esquerda, abre a descrição ao clicar' },
]
export const kindLabel = (value: string) => KINDS.find((k) => k.value === value)?.label ?? value

export const IMAGE_PATH = '/api/announcement-images/'
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']
export const IMAGE_MAX_MB = 5
export const IMAGE_MAX_BYTES = IMAGE_MAX_MB * 1024 * 1024

export const TITLE_MAX = 160
export const CONTENT_MAX = 200_000
export const SUMMARY_MAX = 240
export const LINK_MAX = 500
export const SECONDS_MIN = 3
export const SECONDS_MAX = 120
export const SECONDS_DEFAULT = 10

/** Formatação aceita no conteúdo; todo o resto é descartado ao exibir. */
export const ALLOWED_TAGS = [
  'p', 'div', 'br', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'span', 'font',
  'ul', 'ol', 'li', 'blockquote', 'a', 'img', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
]
const ALLOWED_STYLES = new Set([
  'color', 'background-color', 'font-size', 'font-weight', 'font-style',
  'text-decoration', 'text-decoration-line', 'text-align', 'width',
])

/** Mantém só as propriedades de estilo permitidas, sem url() nem similares. */
export function cleanStyle(style: string, allowed: Set<string> = ALLOWED_STYLES): string {
  return style
    .split(';')
    .map((d) => d.split(':').map((p) => p.trim()))
    .filter(([name, value, ...rest]) =>
      !rest.length && allowed.has(name.toLowerCase()) && /^[\w#%.,()\s-]+$/.test(value ?? '') && !/url|expression/i.test(value))
    .map(([name, value]) => `${name.toLowerCase()}: ${value}`)
    .join('; ')
}

export const isOwnImage = (src: unknown) =>
  typeof src === 'string' && src.startsWith(IMAGE_PATH) && /^[\w-]+$/.test(src.slice(IMAGE_PATH.length))

export const isSafeLink = (href: string) => /^(https?:\/\/|mailto:)/i.test(href)

export const isInternalLink = (href: string) => /^\/(?![/\\])/.test(href)

/** Destino de um card: página do sistema (/kanban) ou endereço http(s). */
export const isCardLink = (href: string) => isInternalLink(href) || /^https?:\/\/[^\s/]/i.test(href)

export type Announcement = {
  id: number
  kind: AnnouncementKind
  title: string
  content: string
  imageId: string | null
  linkUrl: string | null
  startsAt: string
  expiresAt: string | null
  displaySeconds: number
}

export type AnnouncementStatus = 'active' | 'scheduled' | 'expired'

export function announcementStatus(a: Pick<Announcement, 'startsAt' | 'expiresAt'>, now = Date.now()): AnnouncementStatus {
  if (a.expiresAt && new Date(a.expiresAt).getTime() <= now) return 'expired'
  return new Date(a.startsAt).getTime() > now ? 'scheduled' : 'active'
}
