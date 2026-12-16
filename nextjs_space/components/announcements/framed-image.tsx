import { IMAGE_PATH } from '@/lib/announcements'
import { cn } from '@/lib/utils'

/** Mostra a imagem inteira; uma cópia desfocada preenche as sobras. */
export function FramedImage({ imageId, alt, className }: { imageId: string; alt: string; className?: string }) {
  const src = IMAGE_PATH + imageId
  return (
    <div className={cn('relative w-full overflow-hidden bg-muted', className)}>
      <img src={src} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
      <img src={src} alt={alt} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
    </div>
  )
}
