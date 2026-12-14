import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { encryptSecret } from '../lib/crypto'

const prisma = new PrismaClient()

async function main() {
  const raw = process.env.DATABASE_URL!
  const u = new URL(raw)
  const password = decodeURIComponent(u.password)
  const host = u.hostname
  const port = Number(u.port || 5432)
  const database = u.pathname.replace(/^\//, '')
  const username = decodeURIComponent(u.username)

  const existing = await prisma.dataSource.findFirst({ where: { name: 'Metadados (interno)' } })
  const data = {
    name: 'Metadados (interno)',
    host, port, database, username,
    passwordEnc: encryptSecret(password),
    ssl: true,
    isActive: true,
  }
  const ds = existing
    ? await prisma.dataSource.update({ where: { id: existing.id }, data })
    : await prisma.dataSource.create({ data })

  console.log('datasource_id=' + ds.id, 'host=' + host, 'db=' + database, 'user=' + username)

  const screen = await prisma.screen.upsert({
    where: { slug: 'usuarios-por-setor' },
    update: { dataSourceId: ds.id },
    create: {
      name: 'Usuários por setor',
      slug: 'usuarios-por-setor',
      description: 'Exemplo de tela mapeada sobre a tabela users, filtrada por setor.',
      dataSourceId: ds.id,
      baseSql: "SELECT u.id, u.name AS nome, u.email, s.name AS setor, u.job_title AS cargo, u.is_active AS ativo FROM users u LEFT JOIN sectors s ON s.id = u.sector_id",
      sectorColumn: 'setor',
      sortOrder: 0,
      isActive: true,
    },
  })

  const fields = [
    { columnName: 'nome', label: 'Nome', fieldType: 'text', sortOrder: 0 },
    { columnName: 'email', label: 'E-mail', fieldType: 'text', sortOrder: 1 },
    { columnName: 'setor', label: 'Setor', fieldType: 'badge', sortOrder: 2 },
    { columnName: 'cargo', label: 'Cargo', fieldType: 'text', sortOrder: 3 },
    { columnName: 'ativo', label: 'Ativo', fieldType: 'boolean', sortOrder: 4 },
  ]
  for (const f of fields) {
    await prisma.fieldMapping.upsert({
      where: { screenId_columnName: { screenId: screen.id, columnName: f.columnName } },
      update: { label: f.label, fieldType: f.fieldType, sortOrder: f.sortOrder, isVisible: true },
      create: { screenId: screen.id, ...f, isVisible: true, isEditable: false },
    })
  }
  console.log('screen_id=' + screen.id, 'slug=' + screen.slug, 'fields=' + fields.length)
}

main().finally(() => prisma.$disconnect())
