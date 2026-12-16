export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getCurrentUser, audit } from '@/lib/screen-access'
import { ensureUsersDirectory } from '@/lib/users-directory'
import { validateUserField, queryUsers } from '@/lib/users-mapping'
import { loadDataSource } from '@/lib/external-db'

export async function POST(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  if (!user.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  try {
    const data = validateUserField(await req.json())
    const directory = await ensureUsersDirectory()
    if (directory.fields.some(f => f.columnName === data.columnName)) return NextResponse.json({ error: 'Já existe um campo com esta chave.' }, { status: 409 })
    await queryUsers(await loadDataSource(directory.dataSourceId), directory.baseSql, [...directory.fields, data])
    const field = await prisma.fieldMapping.create({ data: { ...data, screenId: directory.id } })
    await audit(user.id, 'CREATE_USER_FIELD', 'field_mapping', field.id, { name: field.label })
    return NextResponse.json(field)
  } catch (e: any) {
    console.error('CREATE_USER_FIELD', e)
    return NextResponse.json({ error: e.message || 'Não foi possível criar o campo.' }, { status: 400 })
  }
}

export async function PATCH(req: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  if (!user.isAdmin) return NextResponse.json({ error: 'Acesso negado.' }, { status: 403 })
  try {
    const { ids } = await req.json()
    const directory = await ensureUsersDirectory()
    const valid = new Set(directory.fields.map(f => f.id))
    if (!Array.isArray(ids) || ids.length !== valid.size || new Set(ids).size !== valid.size || ids.some(id => !valid.has(id))) throw new Error('Lista de campos inválida. Atualize a página.')
    await prisma.$transaction(ids.map((id: number, index: number) => prisma.fieldMapping.update({ where: { id }, data: { sortOrder: index + 1 } })))
    await audit(user.id, 'REORDER_USER_FIELDS', 'screen', directory.id)
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('REORDER_USER_FIELDS', e)
    return NextResponse.json({ error: e.message || 'Não foi possível ordenar.' }, { status: 400 })
  }
}
