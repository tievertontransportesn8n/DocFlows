import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

const DIRECTORY_SLUG = '__usuarios'

const DIRECTORY_FIELDS = [
  { columnName: 'name', label: 'Nome', fieldType: 'text', sortOrder: 1 },
  { columnName: 'username', label: 'Usuário', fieldType: 'text', sortOrder: 2 },
  { columnName: 'email', label: 'E-mail', fieldType: 'text', sortOrder: 3 },
  { columnName: 'job_title', label: 'Cargo', fieldType: 'text', sortOrder: 4 },
  { columnName: 'is_active', label: 'Ativo', fieldType: 'boolean', sortOrder: 5 },
  { columnName: 'last_login_at', label: 'Último acesso', fieldType: 'datetime', sortOrder: 6 },
  { columnName: 'created_at', label: 'Criado em', fieldType: 'datetime', sortOrder: 7 },
]

/**
 * A aba Administração → Usuários lê direto do banco.
 * Não existem mais telas: este script garante apenas a origem interna dos usuários
 * e desativa qualquer tela criada por versões anteriores.
 */
async function main() {
  const ds = await prisma.dataSource.findFirst({ where: { isActive: true }, orderBy: { id: 'asc' } })
  if (!ds) {
    console.error('Nenhuma fonte de dados ativa. Cadastre a conexão em Administração → Integração.')
    process.exit(1)
  }

  await prisma.screen.updateMany({
    where: { slug: { not: DIRECTORY_SLUG } },
    data: { isActive: false },
  })

  const directory = await prisma.screen.upsert({
    where: { slug: DIRECTORY_SLUG },
    update: { dataSourceId: ds.id, isActive: false },
    create: {
      name: 'Usuários (diretório)',
      slug: DIRECTORY_SLUG,
      description: 'Origem dos usuários exibidos em Administração → Usuários.',
      dataSourceId: ds.id,
      baseSql: 'SELECT id, name, username, email, job_title, is_active, last_login_at, created_at FROM users',
      sectorColumn: null,
      sectorId: null,
      isActive: false,
      sortOrder: 99,
    },
  })

  for (const f of DIRECTORY_FIELDS) {
    await prisma.fieldMapping.upsert({
      where: { screenId_columnName: { screenId: directory.id, columnName: f.columnName } },
      update: { label: f.label, fieldType: f.fieldType, sortOrder: f.sortOrder },
      create: {
        screenId: directory.id,
        columnName: f.columnName,
        label: f.label,
        fieldType: f.fieldType,
        isVisible: true,
        isEditable: false,
        sortOrder: f.sortOrder,
      },
    })
  }

  console.log(`OK diretorio=${directory.slug} datasource=${ds.name}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
