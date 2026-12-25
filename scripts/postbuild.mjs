// Completes .next/standalone, so that this one folder is the whole app: copy it anywhere with Node and run server.js.
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, '.next/standalone')
fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true })
fs.cpSync(path.join(root, 'scripts/password.mjs'), path.join(out, 'scripts/password.mjs'))
fs.cpSync(path.join(root, '.next/static'), path.join(out, '.next/static'), { recursive: true })
// the build copies .env next to itself; the secrets stay in one place, and the bookings never belong in a build
for (const f of fs.readdirSync(out)) if (f === 'data' || f.startsWith('.env')) fs.rmSync(path.join(out, f), { recursive: true, force: true })
