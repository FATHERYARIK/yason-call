import { openTimes } from '@/lib/calls'
import { done, fail } from '@/lib/http'
import { allow, clientIp } from '@/lib/limits'
import { getSettings } from '@/lib/settings'

/** The free times for a length: moments in UTC, the browser shows them in the visitor's zone. */
export function GET(req: Request) {
  if (!allow(`slots:${clientIp(req.headers)}`, 240, 10)) return fail('many')
  const s = getSettings(), n = Number(new URL(req.url).searchParams.get('duration'))
  if (!s.schedule.open) return done([])
  return done(openTimes(s, s.schedule.durations.includes(n) ? n : s.schedule.durations[0]))
}
