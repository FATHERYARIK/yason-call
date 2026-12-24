import { accept, callByCode, CallError, cancel, cleanReason, free, guestMove } from '@/lib/calls'
import { body, done, fail } from '@/lib/http'
import { readManageKey } from '@/lib/keys'
import { allow, clientIp } from '@/lib/limits'
import { getSettings } from '@/lib/settings'

/** What a guest does with their own booking. The key from the letter says which one it is and that it is theirs. */
export async function POST(req: Request) {
  const b = await body(req)
  if (!b) return fail('invalid')
  const ip = clientIp(req.headers)
  if (!allow(`manage:${ip}`, 90, 10)) return fail('many')
  const code = readManageKey(b.key), c = code ? callByCode(code) : undefined
  if (!c) return fail('notFound')
  try {
    if (b.action === 'slots') { const s = getSettings(); return done(s.schedule.open ? free(s, (c.endsAt - c.startsAt) / 6e4, { except: c.id }) : []) }
    if (b.action === 'accept') { if (Number(b.at) !== c.proposedAt) return fail('state'); accept(c.id) } // the host may have changed the offer meanwhile
    else if (b.action === 'move') { if (!allow(`moved:${ip}`, 12, 1440, true)) return fail('many'); guestMove(c.id, Number(b.at)); allow(`moved:${ip}`, 12, 1440) }
    else if (b.action === 'cancel') cancel(c.id, 'guest', cleanReason(b.reason))
    else return fail('invalid')
    return done(null)
  } catch (e) {
    if (e instanceof CallError) return fail(e.code)
    console.error('[manage]', e)
    return fail('server')
  }
}
