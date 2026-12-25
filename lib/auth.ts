import 'server-only'
import { randomBytes, randomInt } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { insert, one, run, tx } from './db'
import { HTTPS } from './env'
import { same, sha256 } from './keys'
import { allow, clientIp, forget } from './limits'
import { crowded, easy, foreign, hashPassword, passwordOk } from './password'
import { EMAIL_RE } from './settings'
import { ssoOn } from './sso'
import type { ErrorCode } from './types'

/** One owner. Sessions live in the database (hashed), so signing out really ends them, on one device or on all. */
const DAYS = 30, LONGEST = 90 // a session lives on while it is used, but the password is asked for again at least every three months
// __Host-: only this exact host can set it; a neighbour subdomain cannot plant a cookie. Plain http cannot carry the prefix.
export const SESSION_COOKIE = HTTPS ? '__Host-session' : 'session'
export const MIN_PASSWORD = 10

/** `email` is what the owner signs in with: an address, or a plain login */
export type User = { id: number; email: string }
export const hasUser = () => !!one('SELECT 1 FROM users LIMIT 1')

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token || token.length > 100) return null
  const id = sha256(token), now = Date.now()
  const s = one<User & { createdAt: number; seenAt: number; until: number | null }>('SELECT u.id, u.email, s.createdAt, s.seenAt, s.until FROM sessions s JOIN users u ON u.id = s.userId WHERE s.id = ? AND s.expiresAt > ? AND (s.until IS NULL OR s.until > ?)', [id, now, now])
  if (!s) return null
  if (now - s.seenAt > 36e5) run('UPDATE sessions SET seenAt = ?, expiresAt = ? WHERE id = ?', [now, Math.min(now + DAYS * 864e5, s.createdAt + LONGEST * 864e5, s.until ?? Infinity), id])
  return { id: s.id, email: s.email }
}
/** At the top of every admin page. Actions and routes check with currentUser and answer with an error. */
export async function requireUser(back = '/admin') {
  const u = await currentUser()
  if (!u) redirect(!hasUser() ? '/setup' : ssoOn() ? `/api/sso?to=${encodeURIComponent(back)}` : `/login?next=${encodeURIComponent(back)}`)
  return u
}

type Shared = { sso: string; until: number }
async function startSession(userId: number, shared?: Shared | null) {
  const token = randomBytes(32).toString('base64url'), now = Date.now()
  run('DELETE FROM sessions WHERE expiresAt < ?', [now])
  insert('sessions', { id: sha256(token), userId, createdAt: now, seenAt: now, expiresAt: Math.min(now + DAYS * 864e5, shared?.until ?? Infinity), sso: shared?.sso ?? null, until: shared?.until ?? null, agent: ((await headers()).get('user-agent') ?? '').slice(0, 300) })
  ;(await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: HTTPS, sameSite: 'lax', path: '/', maxAge: (shared ? DAYS : LONGEST) * 86400 })
  console.log(`[login] in${shared ? ' by the shared sign-in' : ''} ip=${clientIp(await headers())}`)
}
/** true = it was the owner who signed out, not a stranger's empty request */
export async function endSession(everywhere = false) {
  const jar = await cookies(), token = jar.get(SESSION_COOKIE)?.value, u = await currentUser()
  if (u && everywhere) { run('DELETE FROM sessions WHERE userId = ?', [u.id]); console.log(`[login] every session ended ip=${clientIp(await headers())}`) }
  if (token) run('DELETE FROM sessions WHERE id = ?', [sha256(token)])
  jar.set(SESSION_COOKIE, '', { httpOnly: true, secure: HTTPS, sameSite: 'lax', path: '/', maxAge: 0 })
  return !!u
}

/** The shared sign-in: only ever called with what a checked ticket says (lib/sso.ts). */
export async function startShared(sso: string, until: number) {
  const u = one<{ id: number }>('SELECT id FROM users ORDER BY id LIMIT 1')
  if (u) await startSession(u.id, { sso, until: Math.min(until, Date.now() + 366 * 864e5) })
}

/** Five wrong tries from one address lock it for a quarter of an hour; five hundred from everywhere close the door for a while. */
export async function signIn(email: string, password: string): Promise<ErrorCode | null> {
  const ip = clientIp(await headers()), key = `login:${ip}`
  if (crowded()) return 'many'
  // counted before the check: it takes time, and many tries sent at once would all get in ahead of the count
  if (!allow(key, 5, 15) || !allow('login:all', 500, 15)) return 'many'
  const u = one<User & { password: string }>('SELECT id, email, password FROM users WHERE email = ?', [email.trim().toLowerCase().slice(0, 254)])
  // an unknown address costs the same time as a wrong password
  const ok = password.length <= 512 && (await passwordOk(password, u?.password ?? 'scrypt$0$0')) && !!u
  if (!ok) { console.warn(`[login] failed ip=${ip}`); return 'login' }
  forget(key)
  if (foreign(u!.password)) run('UPDATE users SET password = ? WHERE id = ?', [await hashPassword(password), u!.id])
  await startSession(u!.id)
  return null
}

export async function changePassword(user: User, old: string, next: string): Promise<ErrorCode | null> {
  if (!allow(`password:${user.id}`, 10, 15)) return 'many'
  const row = one<{ password: string }>('SELECT password FROM users WHERE id = ?', [user.id])
  if (!row || !(await passwordOk(old.slice(0, 512), row.password))) { console.warn(`[password] refused ip=${clientIp(await headers())}`); return 'login' }
  if (next.length < MIN_PASSWORD || next.length > 512) return 'password'
  if (easy(next, user.email)) return 'easy'
  const hash = await hashPassword(next)
  // this browser stays signed in, and by the same right as before
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? '', now = one<{ sso: string | null; until: number | null }>('SELECT sso, until FROM sessions WHERE id = ?', [sha256(token)])
  tx(() => { run('UPDATE users SET password = ? WHERE id = ?', [hash, user.id]); run('DELETE FROM sessions WHERE userId = ?', [user.id]) })
  console.log(`[password] changed ip=${clientIp(await headers())}`)
  await startSession(user.id, now?.sso && now.until ? { sso: now.sso, until: now.until } : null)
  return null
}

// ── the first start ──
// The account is made on the /setup page with a code that only the server's owner can see: SETUP_CODE, or one
// printed to the log. Otherwise whoever opened a fresh install first would own it.
const g = globalThis as unknown as { __setup?: string }
export function setupCode() {
  if (process.env.SETUP_CODE) return process.env.SETUP_CODE
  if (!g.__setup) {
    g.__setup = String(randomInt(0, 1e8)).padStart(8, '0')
    console.log(`\n  First start: open /setup and enter the code ${g.__setup}\n`)
  }
  return g.__setup
}
export async function createOwner(code: string, email: string, password: string): Promise<ErrorCode | null> {
  if (hasUser()) return 'state'
  if (!allow(`setup:${clientIp(await headers())}`, 10, 15) || !allow('setup:all', 40, 15)) return 'many'
  if (!same(sha256(code.trim()), sha256(setupCode()))) return 'setup'
  const mail = email.trim().toLowerCase()
  if (!EMAIL_RE.test(mail) || mail.length > 254) return 'email'
  if (password.length < MIN_PASSWORD || password.length > 512) return 'password'
  if (easy(password, mail)) return 'easy'
  const hash = await hashPassword(password)
  const id = tx(() => (hasUser() ? 0 : insert('users', { email: mail, password: hash, createdAt: Date.now() })))
  if (!id) return 'state'
  await startSession(id)
  return null
}
