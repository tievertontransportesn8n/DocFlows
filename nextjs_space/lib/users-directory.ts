import { prisma } from '@/lib/db'

/** Slug interno da origem de usuários. Não aparece como tela no menu. */
export const USERS_DIRECTORY_SLUG = '__usuarios'

export const DEFAULT_USERS_SQL =
  'SELECT id, name, username, email, job_title, is_active, last_login_at, created_at FROM users'

export const FIELD_LABELS: Record<string, string> = {
  id: 'ID',
  name: 'Nome',
  nome: 'Nome',
  username: 'Usuário',
  usuario: 'Usuário',
  login: 'Usuário',
  email: 'E-mail',
  e_mail: 'E-mail',
  job_title: 'Cargo',
  cargo: 'Cargo',
  is_active: 'Ativo',
  ativo: 'Ativo',
  last_login_at: 'Último acesso',
  created_at: 'Criado em',
  role: 'Perfil',
  perfil: 'Perfil',
  sector: 'Setor',
  setor: 'Setor',
  password_hash: 'Senha',
  senha: 'Senha',
}

export function humanizeColumn(column: string): string {
  const key = column.toLowerCase()
  if (FIELD_LABELS[key]) return FIELD_LABELS[key]
  const clean = column.replace(/_/g, ' ').trim()
  return clean.charAt(0).toUpperCase() + clean.slice(1)
}

function guessType(column: string): string {
  const c = column.toLowerCase()
  if (/(^|_)(is_|ativo|active|flag|enabled)/.test(c)) return 'boolean'
  if (/_at$|_em$|data/.test(c)) return 'datetime'
  return 'text'
}

const DEFAULT_FIELDS = [
  { columnName: 'name', label: 'Nome', fieldType: 'text', sortOrder: 1 },
  { columnName: 'username', label: 'Usuário', fieldType: 'text', sortOrder: 2 },
  { columnName: 'email', label: 'E-mail', fieldType: 'text', sortOrder: 3 },
  { columnName: 'job_title', label: 'Cargo', fieldType: 'text', sortOrder: 4 },
  { columnName: 'is_active', label: 'Ativo', fieldType: 'boolean', sortOrder: 5 },
  { columnName: 'last_login_at', label: 'Último acesso', fieldType: 'datetime', sortOrder: 6 },
  { columnName: 'created_at', label: 'Criado em', fieldType: 'datetime', sortOrder: 7 },
]

const FIELDS_ORDER = [{ sortOrder: 'asc' as const }, { id: 'asc' as const }]

/**
 * Garante a existência da origem de usuários (registro interno, inativo como tela).
 * Reaproveita Screen + FieldMapping para o mapeamento por F2.
 */
export async function ensureUsersDirectory() {
  let screen = await prisma.screen.findUnique({
    where: { slug: USERS_DIRECTORY_SLUG },
    include: { fields: { orderBy: FIELDS_ORDER } },
  })

  if (!screen) {
    const ds = await prisma.dataSource.findFirst({ where: { isActive: true }, orderBy: { id: 'asc' } })
    if (!ds) {
      throw new Error('Nenhuma fonte de dados ativa. Cadastre a conexão em Administração → Integração.')
    }
    screen = await prisma.screen.create({
      data: {
        name: 'Usuários (diretório)',
        slug: USERS_DIRECTORY_SLUG,
        description: 'Origem dos usuários exibidos em Administração → Usuários.',
        dataSourceId: ds.id,
        baseSql: DEFAULT_USERS_SQL,
        isActive: false,
        sortOrder: 99,
        fields: { create: DEFAULT_FIELDS },
      },
      include: { fields: { orderBy: FIELDS_ORDER } },
    })
    return screen
  }

  if (screen.fields.length === 0) {
    await prisma.fieldMapping.createMany({
      data: DEFAULT_FIELDS.map((f) => ({ ...f, screenId: screen!.id })),
    })
    screen = await prisma.screen.findUniqueOrThrow({
      where: { id: screen.id },
      include: { fields: { orderBy: FIELDS_ORDER } },
    })
  }

  return screen
}

/** Cria mapeamentos para colunas novas devolvidas pelo SELECT. */
export async function syncFieldsFromColumns(screenId: number, columns: string[]) {
  const existing = await prisma.fieldMapping.findMany({ where: { screenId } })
  const known = new Set(existing.map((f) => f.columnName))
  let order = existing.reduce((max, f) => Math.max(max, f.sortOrder), 0)

  const toCreate = columns
    .filter((c) => !known.has(c))
    .map((c) => ({
      screenId,
      columnName: c,
      label: humanizeColumn(c),
      fieldType: guessType(c),
      isVisible: !/password|senha|hash|token|secret/i.test(c),
      sortOrder: ++order,
    }))

  if (toCreate.length > 0) {
    await prisma.fieldMapping.createMany({ data: toCreate })
  }

  return prisma.fieldMapping.findMany({ where: { screenId }, orderBy: FIELDS_ORDER })
}
