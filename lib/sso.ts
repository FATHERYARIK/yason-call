import 'server-only'
import { createHmac, randomBytes } from 'node:crypto'
import { run } from './db'
import { APP_URL, SSO } from './env'
import { same, sha256 } from './keys'

/**
 * Shared sign-in: the owner is signed in to another site of theirs, and that site vouches for them here.
 *
 *   1. no session here: the browser goes to SSO_URL?state=…&to=…   (state is the hash of a key kept in this browser)
 *   2. that site, once its owner is signed in there, sends it back to APP_URL/api/sso?ticket=…&to=…
 *   3. the ticket is checked and used up, and a session of our own begins
 *
 * A ticket is a JWT signed with SSO_SECRET (HS256). It is good for this service only (aud), for the browser that
 * asked (state), for a minute or so (exp) and once (jti). No cookie is shared between the two sites: one on the parent
 * domain would be sent to every other subdomain as well.
 *
 * Signing out goes both ways. The other site posts { ticket } with act "out" to /api/sso; our own "Sign out" passes
 * through SSO_URL?out=<ticket with act "leave">, and that site sends the browser on to APP_URL/login.
 */
export type Ticket = {
  /** in: the site lets its owner in here; out: the site ends sessions here; leave: we ask the site to end its own */
  act: 'in' | 'out' | 'leave'
  aud: string; iat: number; exp: number; jti: string
  state?: string
  /** the site's own session: signing out there ends what began from it */
  sid?: string
  /** when that session runs out, in seconds: ours never outlives it */
  until?: number
  /** every session, on every device */
  all?: boolean
}
export const ssoOn = () => !!SSO.url

const LONGEST = 300 // seconds: a ticket made for longer is a mistake on the other side, not a convenience
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url')
const mac = (text: string, secret: string) => createHmac('sha256', secret).update(text).digest('base64url')
const parse = (part: string) => { try { const v = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); return v && typeof v === 'object' ? v : null } catch { return null } }

export function makeTicket(t: Pick<Ticket, 'act'> & Partial<Ticket>, secret = SSO.secret) {
  const now = Math.floor(Date.now() / 1000), text = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ aud: APP_URL, iat: now, exp: now + 60, jti: randomBytes(16).toString('hex'), ...t })}`
  return `${text}.${mac(text, secret)}`
}

/** A ticket is taken once. Kept in memory: it lives for minutes, and after a restart its browser's key still stands guard. */
type Memory = { used: Map<string, number>; over: Map<string, number>; allOver: number }
const g = globalThis as unknown as { __sso?: Memory }
/** `over`, `allOver`: sessions ended lately, and when. A ticket given out just before that must not work just after. */
const m: Memory = (g.__sso ??= { used: new Map(), over: new Map(), allOver: 0 })

/** The ticket, if it is real, ours, for this very action and not used yet; it is used up here. `states`: what this browser asked with, for "in". */
export function takeTicket(raw: unknown, act: 'in' | 'out', states: string[] = []): Ticket | null {
  if (!ssoOn() || typeof raw !== 'string' || raw.length > 2000) return null
  const [head, body, sig, more] = raw.split('.')
  if (!head || !body || !sig || more !== undefined || !same(sig, mac(`${head}.${body}`, SSO.secret))) return null
  if (parse(head)?.alg !== 'HS256') return null
  const t = parse(body) as Ticket | null, now = Math.floor(Date.now() / 1000)
  if (!t || t.act !== act || t.aud !== APP_URL || typeof t.jti !== 'string' || t.jti.length < 16 || t.jti.length > 100) return null
  if (!Number.isInteger(t.exp) || t.exp <= now || !Number.isInteger(t.iat) || t.iat > now + 60 || t.exp - t.iat > LONGEST) return null
  if (t.sid !== undefined && (typeof t.sid !== 'string' || !/^[\w-]{16,100}$/.test(t.sid))) return null
  if (act === 'in' && (typeof t.state !== 'string' || !states.some((s) => same(s, t.state!)) || !t.sid || !Number.isInteger(t.until) || t.until! <= now)) return null
  if (t.all !== undefined && typeof t.all !== 'boolean') return null
  if (act === 'out' && !t.sid && t.all !== true) return null
  for (const list of [m.used, m.over]) for (const [id, until] of list) if (until <= now) list.delete(id)
  if (m.used.has(t.jti) || (act === 'in' && (m.over.has(t.sid!) || t.iat <= m.allOver))) return null
  m.used.set(t.jti, t.exp)
  return t
}

/**
 * The other site's session is over, and so is everything that began from it. Sessions begun by the password go too: nobody
 * can say which browser they are in, and "signed out" must not leave this one open. null = all sessions, on every device.
 */
export function endShared(sso: string | null) {
  const now = Math.floor(Date.now() / 1000)
  if (sso === null) m.allOver = now; else m.over.set(sso, now + LONGEST + 60)
  return sso === null ? run('DELETE FROM sessions') : run('DELETE FROM sessions WHERE sso = ? OR sso IS NULL', [sso])
}

// ── the key kept in the browser that asks to be let in ──
export const newKey = () => randomBytes(32).toString('base64url')
export const KEY_RE = /^[\w-]{43}$/
/** what the other site sees of it: enough to tie a ticket to this browser, useless for anything else */
export const stateOf = (key: string) => sha256(`sso\n${key}`)

/** where the browser goes to be vouched for */
export function askUrl(key: string, to: string) {
  const u = new URL(SSO.url)
  u.searchParams.set('state', stateOf(key)); u.searchParams.set('to', to)
  return u.href
}
/** where it goes after signing out here, so the other site signs out too */
export function leaveUrl(all: boolean) {
  const u = new URL(SSO.url)
  u.searchParams.set('out', makeTicket({ act: 'leave', ...(all ? { all } : {}) }))
  return u.href
}
