import 'server-only'
import { openTimes } from './calls'
import { bookingView } from './page'
import type { Lang } from './time'
import { LIMITS, type Settings } from './types'

type Query = Record<string, string | string[] | undefined>
const str = (v: Query[string], max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
/** For the page and the widget alike. ?duration, ?name, ?email and ?comment fill the form in beforehand. */
export function bookingProps(s: Settings, lang: Lang, q: Query) {
  const n = Number(q.duration), duration = s.schedule.durations.includes(n) ? n : s.schedule.durations[0]
  return { view: bookingView(s, lang), duration, slots: s.schedule.open ? openTimes(s, duration) : [], prefill: { name: str(q.name, LIMITS.name), email: str(q.email, LIMITS.email), comment: str(q.comment, LIMITS.comment) } }
}
