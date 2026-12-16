import type { Announcement as Row } from '@prisma/client'
import { prisma } from '@/lib/db'
import {
  Announcement, AnnouncementKind, CONTENT_MAX, IMAGE_PATH, KINDS, LINK_MAX, SECONDS_DEFAULT, SECONDS_MAX, SECONDS_MIN,
  SUMMARY_MAX, TITLE_MAX, isCardLink,
} from '@/lib/announcements'

export const serializeAnnouncement = (a: Row): Announcement => ({
  id: a.id,
  kind: a.kind as AnnouncementKind,
  title: a.title,
  content: a.content,
  imageId: a.imageId,
  linkUrl: a.linkUrl,
  startsAt: a.startsAt.toISOString(),
  expiresAt: a.expiresAt?.toISOString() ?? null,
  displaySeconds: a.displaySeconds,
})

/** Novidades em vigor agora, da mais recente para a mais antiga. */
export async function getActiveAnnouncements(): Promise<Announcement[]> {
  const now = new Date()
  const rows = await prisma.announcement.findMany({
    where: { startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
  })
  return rows.map(serializeAnnouncement)
}

type Input = Omit<Announcement, 'id' | 'startsAt' | 'expiresAt'> & { startsAt: Date; expiresAt: Date | null }

/** Valida o corpo da requisição; campos que o tipo não usa são ignorados. startsAt vazio = entra em vigor agora. */
export async function parseAnnouncement(body: any): Promise<{ data: Input } | { error: string }> {
  const kind = KINDS.find((k) => k.value === body?.kind)?.value
  if (!kind) return { error: 'Escolha onde a novidade aparece.' }
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (!title) return { error: 'Informe o título.' }
  if (title.length > TITLE_MAX) return { error: `O título pode ter até ${TITLE_MAX} caracteres.` }

  const content = kind === 'BANNER' || typeof body.content !== 'string' ? '' : body.content.trim()
  if (kind === 'CARD' && content.length > SUMMARY_MAX) return { error: `O resumo pode ter até ${SUMMARY_MAX} caracteres.` }
  if (kind === 'LISTA') {
    const hasText = content.replace(/<[^>]*>|&nbsp;/g, '').trim() !== ''
    if (!hasText && !content.includes(IMAGE_PATH)) return { error: 'Escreva a descrição.' }
    if (content.length > CONTENT_MAX) return { error: 'A descrição é longa demais.' }
  }

  const imageId = kind !== 'LISTA' && typeof body.imageId === 'string' && body.imageId ? body.imageId : null
  if (kind === 'BANNER' && !imageId) return { error: 'Envie a imagem do carrossel.' }
  if (imageId && !(await prisma.announcementImage.count({ where: { id: imageId } }))) {
    return { error: 'A imagem não foi encontrada. Envie novamente.' }
  }

  const linkUrl = kind === 'CARD' && typeof body.linkUrl === 'string' ? body.linkUrl.trim() : null
  if (kind === 'CARD' && (!linkUrl || linkUrl.length > LINK_MAX || !isCardLink(linkUrl))) {
    return { error: 'Informe um destino válido: uma página do sistema ou um endereço http(s).' }
  }

  const startsAt = body.startsAt ? new Date(body.startsAt) : new Date()
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null
  if (Number.isNaN(startsAt.getTime()) || (expiresAt && Number.isNaN(expiresAt.getTime()))) return { error: 'Data inválida.' }
  if (expiresAt && expiresAt <= startsAt) return { error: 'A expiração deve ser depois da entrada em vigor.' }

  const displaySeconds = kind === 'BANNER' ? body.displaySeconds ?? SECONDS_DEFAULT : SECONDS_DEFAULT
  if (!Number.isInteger(displaySeconds) || displaySeconds < SECONDS_MIN || displaySeconds > SECONDS_MAX) {
    return { error: `O tempo na tela deve ficar entre ${SECONDS_MIN} e ${SECONDS_MAX} segundos.` }
  }
  return { data: { kind, title, content, imageId, linkUrl, startsAt, expiresAt, displaySeconds } }
}

/** Apaga imagens que nenhuma novidade usa. As recentes ficam: podem estar em um texto ainda não salvo. */
export async function removeUnusedImages() {
  const limit = new Date(Date.now() - 24 * 60 * 60 * 1000)
  try {
    const old = await prisma.announcementImage.findMany({ where: { createdAt: { lt: limit } }, select: { id: true } })
    for (const { id } of old) {
      if (!(await prisma.announcement.count({ where: { OR: [{ imageId: id }, { content: { contains: id } }] } }))) {
        await prisma.announcementImage.deleteMany({ where: { id } })
      }
    }
  } catch (e) {
    console.error('ANNOUNCEMENT_IMAGES', e)
  }
}
