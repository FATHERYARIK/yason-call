// A forgotten password: gives the owner a new one and signs out every device.
//   docker compose exec app node scripts/password.mjs      with Docker
//   sudo -u yason-call node scripts/password.mjs           without Docker, as the user the service runs as
import { randomBytes, scryptSync } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const root = path.resolve(import.meta.dirname, '..'), env = path.join(root, '.env')
if (fs.existsSync(env)) process.loadEnvFile(env)
const file = path.join(path.resolve(root, process.env.DATA_DIR || 'data'), 'calls.db')
const stop = (text) => { console.error(text); process.exit(1) }
if (!fs.existsSync(file)) stop(`There is no database at ${file}. Is DATA_DIR right?`)

const db = new DatabaseSync(file, { timeout: 5000 })
const owner = db.prepare('SELECT id, email FROM users ORDER BY id LIMIT 1').get()
if (!owner) stop('There is no account yet: open /setup in the browser.')
// written the way lib/password.ts reads it
const password = randomBytes(12).toString('base64url'), salt = randomBytes(16).toString('hex')
const hash = scryptSync(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 }).toString('hex')
db.exec('BEGIN IMMEDIATE')
db.prepare('UPDATE users SET password = ? WHERE id = ?').run(`scrypt$${salt}$${hash}`, owner.id)
db.prepare('DELETE FROM sessions WHERE userId = ?').run(owner.id)
db.exec('COMMIT')
db.close()
console.log(`Login: ${owner.email}\nNew password: ${password}\nChange it in the admin: Settings, Access.`)
