/** Tipos de banco aceitos na Integração. Usado no servidor e na interface. */
export const DB_TYPES = {
  postgresql: { label: 'PostgreSQL', port: 5432 },
  mysql: { label: 'MySQL / MariaDB', port: 3306 },
} as const

export type DbType = keyof typeof DB_TYPES

export const isDbType = (value: unknown): value is DbType => typeof value === 'string' && Object.keys(DB_TYPES).includes(value)
