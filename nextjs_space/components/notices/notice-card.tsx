import { AlertTriangle, Info, Megaphone, Wrench } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MyNotice, formatDateTime, noticeType } from '@/lib/notices'

const ICONS = { INFO: Info, ATENCAO: AlertTriangle, URGENTE: Megaphone, MANUTENCAO: Wrench } as const

/** Conteúdo de um aviso (usado no popup central e na lista do sininho). */
export function NoticeCard({ notice, large = false }: { notice: MyNotice; large?: boolean }) {
  const t = noticeType(notice.type)
  const Icon = ICONS[t.value]
  return (
    <div>
      <div className={cn('mb-2 flex items-center gap-2 text-xs font-medium', t.text)}>
        <Icon className={large ? 'h-5 w-5' : 'h-4 w-4'} /> {t.label}
      </div>
      <h3 className={cn('font-semibold leading-snug', large ? 'text-xl' : 'text-sm')}>{notice.title}</h3>
      <p className={cn('mt-2 whitespace-pre-wrap break-words text-muted-foreground', large ? 'text-base text-foreground/90' : 'text-sm')}>{notice.message}</p>
      <p className="mt-3 text-xs text-muted-foreground">
        {notice.authorName} · {formatDateTime(notice.createdAt)}
        {notice.endsAt && <> · exibido até {formatDateTime(notice.endsAt)}</>}
      </p>
    </div>
  )
}
