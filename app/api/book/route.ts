import { book, CallError } from '@/lib/calls'
import { body, done, fail } from '@/lib/http'
import { manageKey } from '@/lib/keys'
import { allow, clientIp } from '@/lib/limits'
import type { BookingInput } from '@/lib/types'

export async function POST(req: Request) {
  const b = (await body(req)) as BookingInput | null
  if (!b || b.website) return fail('invalid')
  if (!allow(`book:${clientIp(req.headers)}`, 12, 10) || !allow('book:all', 300, 10)) return fail('many')
  try {
    const c = book(b)
    return done({ key: manageKey(c.code), status: c.status })
  } catch (e) {
    if (e instanceof CallError) return fail(e.code)
    console.error('[book]', e)
    return fail('server')
  }
}
