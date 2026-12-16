'use client'

import { useCallback, useEffect, useState } from 'react'
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { AnnouncementDialog } from '@/components/announcements/announcement-dialog'
import { Topbar } from '@/components/layout/topbar'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Announcement, AnnouncementStatus, announcementStatus, kindLabel } from '@/lib/announcements'

const STATUS: Record<AnnouncementStatus, { label: string; variant: 'default' | 'secondary' | 'outline' }> = {
  active: { label: 'No ar', variant: 'default' },
  scheduled: { label: 'Programada', variant: 'secondary' },
  expired: { label: 'Expirada', variant: 'outline' },
}

const formatDate = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function AnnouncementsManagement() {
  const [items, setItems] = useState<Announcement[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Announcement | null>(null)
  const [, tick] = useState(0)

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/announcements').catch(() => null)
    setFailed(!res?.ok)
    if (res?.ok) setItems(await res.json())
  }, [])
  useEffect(() => { void load() }, [load])

  // A situação depende da hora: recalcula a cada meio minuto.
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(timer)
  }, [])

  async function remove(item: Announcement) {
    const res = await fetch(`/api/admin/announcements/${item.id}`, { method: 'DELETE' }).catch(() => null)
    if (res?.ok) toast.success('Novidade excluída')
    else toast.error('Não foi possível excluir a novidade.')
    void load()
  }

  return (
    <div>
      <Topbar />
      <div className="mx-auto max-w-[1200px] space-y-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight"><Megaphone className="h-6 w-6 text-primary" /> Cadastrar Novidades</h1>
            <p className="text-sm text-muted-foreground">Imagens, notícias e textos exibidos na página Novidades para todos os usuários.</p>
          </div>
          <Button onClick={() => setEditing('new')}><Plus className="mr-2 h-4 w-4" /> Adicionar novidade</Button>
        </div>

        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Título</TableHead>
                  <TableHead>Onde aparece</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Entra em vigor</TableHead>
                  <TableHead>Expira em</TableHead>
                  <TableHead className="w-24"><span className="sr-only">Ações</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items?.map((item) => {
                  const status = STATUS[announcementStatus(item)]
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="max-w-md">
                        <button type="button" className="text-left font-medium hover:underline" onClick={() => setEditing(item)}>{item.title}</button>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{kindLabel(item.kind)}</TableCell>
                      <TableCell><Badge variant={status.variant} className="whitespace-nowrap">{status.label}</Badge></TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{formatDate(item.startsAt)}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{item.expiresAt ? formatDate(item.expiresAt) : 'Indefinido'}</TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <Button variant="ghost" size="icon" aria-label={`Editar ${item.title}`} onClick={() => setEditing(item)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={`Excluir ${item.title}`} onClick={() => setDeleting(item)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
                {!items?.length && (
                  <TableRow>
                    <TableCell colSpan={6} className="py-12 text-center text-sm text-muted-foreground">
                      {failed ? 'Não foi possível carregar as novidades. Recarregue a página.' : items ? 'Nenhuma novidade cadastrada.' : 'Carregando...'}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {editing && (
        <AnnouncementDialog
          announcement={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load() }}
        />
      )}

      <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir novidade?</AlertDialogTitle>
            <AlertDialogDescription>“{deleting?.title}” sai da página Novidades e da lista. Não é possível desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => { if (deleting) void remove(deleting) }}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
