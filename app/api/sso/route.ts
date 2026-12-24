import { cookies, headers } from 'next/headers'
import { currentUser, hasUser, startShared } from '@/lib/auth'
import { APP_URL, HTTPS } from '@/lib/env'
import { body, done, fail, ownPage } from '@/lib/http'
import { allow, clientIp } from '@/lib/limits'
import { askUrl, endShared, KEY_RE, newKey, ssoOn, stateOf, takeTicket } from '@/lib/sso'

/** The shared sign-in, see lib/sso.ts. Turned on by SSO_URL and SSO_SECRET. */
const KEY_COOKIE = HTTPS ? '__Host-sso-' : 'sso-'
const COOKIE = { httpOnly: true, secure: HTTPS, sameSite: 'lax', path: '/' } as const
const go = (to: string) => new Response(null, { status: 303, headers: { Location: to.startsWith('/') ? APP_URL + to : to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })

/** Without a ticket: off to the other site for one. With a ticket: in, or to the sign-in page with a word about it. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, to = ownPage(q.get('to')), ticket = q.get('ticket')
  if (!hasUser()) return go('/setup')
  if (await currentUser()) return go(to)
  if (!ssoOn()) return go(`/login?next=${encodeURIComponent(to)}`)
  const failed = `/login?sso=failed&next=${encodeURIComponent(to)}` // never back to the start by itself: that could go round for ever

  // A browser that opens several tabs at once asks several times before it has any cookie. Each key has a cookie of its
  // own name, so they do not wipe one another out and every tab gets in; a tab that comes later takes a key already there.
  const jar = await cookies(), keys = jar.getAll().filter((c) => c.name.startsWith(KEY_COOKIE) && KEY_RE.test(c.value)).slice(0, 20)
  if (ticket === null) {
    const key = keys[0]?.value ?? newKey()
    jar.set(KEY_COOKIE + stateOf(key).slice(0, 8), key, { ...COOKIE, maxAge: 1800 })
    return go(askUrl(key, to))
  }
  const t = takeTicket(ticket, 'in', keys.map((k) => stateOf(k.value)))
  if (!t) {
    // no limit on tries: a ticket cannot be guessed, and a stranger behind the same address must not shut the owner out
    const ip = clientIp(await headers())
    if (allow(`sso-log:${ip}`, 5, 10)) console.warn(`[sso] refused ip=${ip}`)
    return go(failed)
  }
  for (const k of keys) jar.set(k.name, '', { ...COOKIE, maxAge: 0 })
  await startShared(t.sid!, t.until! * 1000)
  return go(to)
}

/** From the other site's server: its owner has signed out there. */
export async function POST(req: Request) {
  if (!ssoOn()) return fail('notFound')
  const t = takeTicket((await body(req, 5000))?.ticket, 'out')
  if (!t) return fail('auth')
  endShared(t.all === true ? null : t.sid!)
  return done(null)
}
