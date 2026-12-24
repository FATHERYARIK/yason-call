import { createOwner, endSession, signIn } from '@/lib/auth'
import { body, done, fail } from '@/lib/http'
import { getSettings, putSection } from '@/lib/settings'
import { leaveUrl, ssoOn } from '@/lib/sso'
import { LANGS } from '@/lib/types'

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
/** Signing in and out, and the first account. */
export async function POST(req: Request) {
  const b = await body(req, 5000)
  if (!b) return fail('invalid')
  if (b.action === 'login') { const e = await signIn(str(b.email, 254), str(b.password, 600)); return e ? fail(e) : done(null) }
  if (b.action === 'logout') {
    const all = b.everywhere === true, was = await endSession(all)
    // with the shared sign-in one "Sign out" is for both sites: otherwise the next visit would let them straight back in
    return done({ to: was && ssoOn() ? leaveUrl(all) : '/login' })
  }
  if (b.action === 'setup') {
    const e = await createOwner(str(b.code, 100), str(b.email, 254), str(b.password, 600))
    if (e) return fail(e)
    // the first answers the browser can give by itself: where letters go, the main language, the time zone
    const s = getSettings(), lang = LANGS.find((l) => l === b.lang)
    if (!s.notify.email) putSection('notify', { email: str(b.email, 254) })
    if (lang) putSection('brand', { langs: [lang, ...s.brand.langs.filter((l) => l !== lang)] })
    if (s.schedule.tz === 'UTC' && !s.schedule.open) putSection('schedule', { tz: b.tz })
    return done(null)
  }
  return fail('invalid')
}
