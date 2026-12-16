export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { listChanges } from '@/lib/audit'
import { ensureUsersDirectory } from '@/lib/users-directory'
import { queryUsers, validateUserField } from '@/lib/users-mapping'
import { loadDataSource } from '@/lib/external-db'

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const fieldId = Number(id)
  if (!Number.isFinite(fieldId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })

  try {
    const directory = await ensureUsersDirectory()
    const current = directory.fields.find(f => f.id === fieldId)
    if (!current) return NextResponse.json({ error: 'Campo não encontrado em Usuários.' }, { status: 404 })
    const data = validateUserField({ ...current, ...body })
    if (directory.fields.some(f => f.id !== fieldId && f.columnName === data.columnName)) return NextResponse.json({ error: 'Já existe um campo com esta chave.' }, { status: 409 })
    await queryUsers(await loadDataSource(directory.dataSourceId), directory.baseSql, directory.fields.map(f => f.id === fieldId ? data : f))
    const updated = await prisma.fieldMapping.update({ where: { id: fieldId }, data })
    await audit(user.id, 'UPDATE_FIELD', 'field_mapping', fieldId, {
      name: updated.label,
      changes: listChanges([
        ['Rótulo', current.label, updated.label],
        ['Chave', current.columnName, updated.columnName],
        ['Tipo', current.fieldType, updated.fieldType],
        ['SQL do campo', current.sqlExpression, updated.sqlExpression],
        ['Visível', current.isVisible, updated.isVisible],
        ['Editável', current.isEditable, updated.isEditable],
        ['Ordem', current.sortOrder, updated.sortOrder],
      ]),
    })
    return NextResponse.json(updated)
  } catch (e: any) {
    console.error('UPDATE_USER_FIELD', e)
    return NextResponse.json({ error: e.message || 'Não foi possível salvar o campo.' }, { status: 400 })
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser()
  if (!user?.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })

  const { id } = await params
  const fieldId = Number(id)
  if (!Number.isFinite(fieldId)) return NextResponse.json({ error: 'ID inválido.' }, { status: 400 })

  const deleted = await prisma.fieldMapping.delete({ where: { id: fieldId } })
  await audit(user.id, 'DELETE_FIELD', 'field_mapping', fieldId, { name: deleted.label })
  return NextResponse.json({ ok: true })
}
