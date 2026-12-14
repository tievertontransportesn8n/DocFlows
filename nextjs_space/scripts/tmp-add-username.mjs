import 'dotenv/config'
import pg from 'pg'
const c = new pg.Client({ connectionString: process.env.DATABASE_URL })
await c.connect()
await c.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(60)')
await c.query('CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users(username)')
await c.query('CREATE INDEX IF NOT EXISTS users_username_idx ON users(username)')
const r = await c.query('SELECT id, username, email FROM users ORDER BY id')
console.log(r.rows)
await c.end()
