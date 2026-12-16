import { toast } from 'sonner'

/** Envia uma imagem das novidades e devolve o id; em caso de falha avisa e devolve null. */
export async function uploadImage(file: File): Promise<string | null> {
  const res = await fetch('/api/admin/announcements/images', {
    method: 'POST', headers: { 'Content-Type': file.type }, body: file,
  }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (res?.ok && data?.id) return data.id
  toast.error(data?.error ?? 'Não foi possível enviar a imagem.')
  return null
}
