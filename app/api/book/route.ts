import { book, CallError } from '@/lib/calls'
import { body, done, fail } from '@/lib/http'
import { manageKey } from '@/lib/keys'
import { saveLinks } from '@/lib/letters'
import { allow, clientIp } from '@/lib/limits'
import { getSettings } from '@/lib/settings'
import type { BookingInput } from '@/lib/types'

export async function POST(req: Request) {
  const b = (await body(req)) as BookingInput | null
  if (!b || b.website) return fail('invalid')
  // tries, and bookings that were made: one address on the network cannot take the whole calendar
  const ip = clientIp(req.headers), made = `booked:${ip}`
  if (!allow(`book:${ip}`, 12, 10) || !allow(made, 6, 1440, true)) return fail('many')
  try {
    const c = book(b)
    allow(made, 6, 1440)
    return done({ key: manageKey(c.code), status: c.status, save: saveLinks(getSettings(), c) })
  } catch (e) {
    if (e instanceof CallError) return fail(e.code)
    console.error('[book]', e)
    return fail('server')
  }
}
