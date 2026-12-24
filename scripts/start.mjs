// `npm start`: reads .env, then runs the built app. The app changes its working folder, so the data folder is made
// absolute here: otherwise "./data" would mean a folder inside the build, and the next build would wipe it.
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..'), env = path.join(root, '.env')
if (fs.existsSync(env)) process.loadEnvFile(env)
process.env.DATA_DIR = path.resolve(root, process.env.DATA_DIR || 'data')
process.env.NODE_ENV = 'production'
await import(new URL('../.next/standalone/server.js', import.meta.url).href)
