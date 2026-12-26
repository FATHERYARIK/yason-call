import 'server-only'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { LANGS } from '@/locales/langs'

/** Everything the service is told from outside. The rest is set up in the admin and lives in the database. */
export const PROD = process.env.NODE_ENV === 'production'
/** the public address, without a slash at the end */
export const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '')
export const HTTPS = APP_URL.startsWith('https://')
// the built app runs from its own folder, which every build replaces: a relative path would lose the bookings
if (PROD && process.env.NEXT_PHASE !== 'phase-production-build' && !path.isAbsolute(process.env.DATA_DIR || '')) throw new Error('DATA_DIR must be an absolute path')
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || './data')

/** The language the owner's pages open in; empty: the main language of the pages. The switch in the admin still changes it. */
export const ADMIN_LANG = process.env.ADMIN_LANG || ''
if (ADMIN_LANG && process.env.NEXT_PHASE !== 'phase-production-build' && !LANGS.some((l) => l === ADMIN_LANG)) throw new Error(`ADMIN_LANG must be one of: ${LANGS.join(', ')}`)

/** LIVEKIT_URL is for this server (may be local); LIVEKIT_PUBLIC_URL is what a browser connects to */
export const LIVEKIT = {
  key: process.env.LIVEKIT_API_KEY || '',
  secret: process.env.LIVEKIT_API_SECRET || '',
  url: (process.env.LIVEKIT_URL || 'http://127.0.0.1:7880').replace(/^ws/, 'http'),
  publicUrl: (process.env.LIVEKIT_PUBLIC_URL || APP_URL).replace(/^http/, 'ws'),
}
export const livekitReady = () => !!(LIVEKIT.key && LIVEKIT.secret)

/** The owner's other site, whose sign-in counts here too (lib/sso.ts). Without SSO_URL there is only the password. */
export const SSO = { url: process.env.SSO_URL || '', secret: process.env.SSO_SECRET || '', name: '' }
if (SSO.url && process.env.NEXT_PHASE !== 'phase-production-build') {
  if (!URL.canParse(SSO.url) || (HTTPS && !SSO.url.startsWith('https://'))) throw new Error('SSO_URL must be a full https:// address')
  if (SSO.secret.length < 32) throw new Error('SSO_SECRET must be at least 32 characters')
  SSO.name = process.env.SSO_NAME || new URL(SSO.url).hostname
}

/**
 * The secret that signs guests' links and seals the SMTP password. From APP_SECRET, or made once and kept in the
 * data folder, so a first start needs no setup. Changing it breaks the links in letters already sent.
 */
let cached = ''
export function appSecret() {
  if (cached) return cached
  const given = process.env.APP_SECRET
  if (given) {
    if (given.length < 32) throw new Error('APP_SECRET must be at least 32 characters')
    return (cached = given)
  }
  const file = path.join(DATA_DIR, 'secret.key')
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 })
  try { fs.writeFileSync(file, randomBytes(48).toString('base64url'), { flag: 'wx', mode: 0o600 }) } catch { /* made before */ }
  return (cached = fs.readFileSync(file, 'utf8').trim())
}
