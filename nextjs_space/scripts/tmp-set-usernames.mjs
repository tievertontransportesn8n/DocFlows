import 'dotenv/config'
import pg from 'pg'
import bcrypt from 'bcryptjs'
const c = new pg.Client({ connectionString: process.env.DATABASE_URL })
await c.connect()
const rows = [
  ['admin', 'admin@docflows.local', 'admin123'],
  ['editor', 'editor@docflows.local', 'editor123'],
  ['leitor', 'leitor@docflows.local', 'leitor123'],
]
for (const [username, email, pwd] of rows) {
  const hash = await bcrypt.hash(pwd, 10)
  const r = await c.query('UPDATE users SET username=$1, password_hash=$2 WHERE email=$3 RETURNING id, username, email', [username, hash, email])
  console.log(r.rows)
}
await c.end()
