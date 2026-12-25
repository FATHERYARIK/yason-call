import { currentUser } from '@/lib/auth'
import { callByCode, setLocked } from '@/lib/calls'
import { LIVEKIT } from '@/lib/env'
import { body, done, fail } from '@/lib/http'
import { CODE_RE } from '@/lib/keys'
import { allow, clientIp } from '@/lib/limits'
import { LIMITS } from '@/lib/types'
import { doorState, endForAll, enter, inside, kick } from '@/lib/visits'

/** How many are inside, for those at the door. Only the number: who they are is seen in the call. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params, ip = clientIp(req.headers)
  if (!allow(`look:${ip}`, 400, 10)) return fail('many')
  const c = CODE_RE.test(code) ? callByCode(code) : undefined
  if (!c) return fail(allow(`room-miss:${ip}`, 20, 60) ? 'notFound' : 'many')
  return done({ people: doorState(c) === 'open' || (await currentUser()) ? inside(c.id) : 0 })
}

/** Into the room, and what the host may do there. The host is whoever is signed in to the admin. */
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params, b = await body(req, 4000), ip = clientIp(req.headers)
  if (!b) return fail('invalid')
  if (!allow(`room:${ip}`, 60, 10)) return fail('many')
  const c = CODE_RE.test(code) ? callByCode(code) : undefined
  if (!c) return fail(allow(`room-miss:${ip}`, 20, 60) ? 'notFound' : 'many') // guessing addresses ends quickly
  const host = !!(await currentUser())
  if (b.action === 'enter') {
    const name = typeof b.name === 'string' ? b.name.normalize('NFC').replace(/[\p{C}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.name) : ''
    if (!name) return fail('name')
    if (typeof b.device !== 'string' || !/^[\w-]{16,64}$/.test(b.device)) return fail('invalid')
    const r = await enter(c, { host, device: b.device, name })
    return 'token' in r ? done({ token: r.token, url: LIVEKIT.publicUrl }) : fail(r.error)
  }
  if (!host) return fail('auth')
  try {
    if (b.action === 'end') await endForAll(c)
    else if (b.action === 'lock') setLocked(c.id, b.on === true)
    else if (b.action === 'kick' && typeof b.identity === 'string' && /^g-[\w-]{10,40}$/.test(b.identity)) await kick(c, b.identity)
    else return fail('invalid')
    return done(null)
  } catch (e) { console.error('[room]', e); return fail('server') }
}
