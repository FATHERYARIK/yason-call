// Completes .next/standalone, so that this one folder is the whole app: copy it anywhere with Node and run server.js.
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, '.next/standalone')
fs.cpSync(path.join(root, 'public'), path.join(out, 'public'), { recursive: true })
fs.cpSync(path.join(root, '.next/static'), path.join(out, '.next/static'), { recursive: true })
for (const bad of ['data', '.env']) if (fs.existsSync(path.join(out, bad))) throw new Error(`${bad} got into the build`)
