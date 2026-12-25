// `npm start`: reads .env, then runs the built app. The app changes its working folder, so the data folder is made
// absolute here: otherwise "./data" would mean a folder inside the build, and the next build would wipe it.
import fs from 'node:fs'
import path from 'node:path'
import { parseEnv } from 'node:util'

const root = path.resolve(import.meta.dirname, '..'), env = path.join(root, '.env')
if (fs.existsSync(env)) process.loadEnvFile(env)
// only from .env: many systems keep the computer's name in HOSTNAME, and the service would listen there, open to everybody
process.env.HOSTNAME = (fs.existsSync(env) && parseEnv(fs.readFileSync(env, 'utf8')).HOSTNAME) || '127.0.0.1'
process.env.DATA_DIR = path.resolve(root, process.env.DATA_DIR || 'data')
process.env.NODE_ENV = 'production'
await import(new URL('../.next/standalone/server.js', import.meta.url).href)
