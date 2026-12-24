import { addDays, dateIn, toMin, weekday, zoned } from './time'

/** One stretch of open hours, ["10:00", "13:00"]; the end may be "24:00". */
export type Window = [string, string]
/** 1 = Monday … 7 = Sunday; a day that is missing or empty is a day off */
export type Weekly = Record<string, Window[]>

export type SlotRules = {
  tz: string
  weekly: Weekly
  /** minutes between the starts that are offered */
  step: number
  /** free minutes kept before and after every call */
  buffer: number
  /** a call cannot be booked later than this many hours before it */
  notice: number
  /** how many days ahead the calendar is open */
  horizon: number
  /** calls a day at most; 0 = no limit */
  perDay: number
}
export type Busy = { start: number; end: number }

const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/

/** Checks and tidies the windows of a day: sorted, joined where they touch or overlap. null = not valid. */
export function cleanWindows(v: unknown): Window[] | null {
  if (!Array.isArray(v) || v.length > 12) return null
  const out: [number, number][] = []
  for (const w of v) {
    if (!Array.isArray(w) || w.length !== 2 || typeof w[0] !== 'string' || typeof w[1] !== 'string') return null
    if (!TIME.test(w[0]) || !(TIME.test(w[1]) || w[1] === '24:00')) return null
    const a = toMin(w[0]), b = toMin(w[1])
    if (b <= a) return null
    out.push([a, b])
  }
  out.sort((x, y) => x[0] - y[0])
  const joined: [number, number][] = []
  for (const [a, b] of out) {
    const last = joined[joined.length - 1]
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else joined.push([a, b])
  }
  const t = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`
  return joined.map(([a, b]) => [t(a), t(b)])
}

/** The open hours of a date: its own ones when it has them, else those of its weekday. */
export const windowsOf = (date: string, rules: Pick<SlotRules, 'weekly'>, days: Map<string, Window[]>) => days.get(date) ?? rules.weekly[String(weekday(date))] ?? []

/**
 * The starts that can be booked, as UTC milliseconds in order. Pure: the same answer for the page that shows the
 * times and for the check inside the booking transaction.
 */
export function freeSlots(o: { rules: SlotRules; days: Map<string, Window[]>; busy: Busy[]; duration: number; now: number; from?: number; to?: number }): number[] {
  const { rules: r, days, busy, duration, now } = o
  const min = Math.max(now + r.notice * 36e5, o.from ?? 0)
  // the horizon is counted in the owner's calendar days, the last one whole
  const lastDate = addDays(dateIn(new Date(now), r.tz), r.horizon)
  const max = Math.min(zoned(addDays(lastDate, 1), 0, r.tz)?.getTime() ?? Infinity, o.to ?? Infinity)
  if (min >= max || duration <= 0 || r.step <= 0) return []

  const perDay = new Map<string, number>()
  if (r.perDay > 0) for (const b of busy) { const d = dateIn(new Date(b.start), r.tz); perDay.set(d, (perDay.get(d) ?? 0) + 1) }

  const gap = r.buffer * 6e4, len = duration * 6e4
  const out: number[] = []
  const end = dateIn(new Date(max), r.tz)
  for (let date = dateIn(new Date(min), r.tz), n = 0; date <= end && n < 400; date = addDays(date, 1), n++) {
    if (r.perDay > 0 && (perDay.get(date) ?? 0) >= r.perDay) continue
    for (const [a, b] of windowsOf(date, r, days)) {
      const close = zoned(date, toMin(b), r.tz)?.getTime()
      for (let t = toMin(a); t + duration <= toMin(b); t += r.step) {
        const at = zoned(date, t, r.tz)?.getTime()
        if (at === undefined || at < min || at >= max) continue
        if (close !== undefined && at + len > close) continue // the clock jumped forward inside the window
        if (busy.some((x) => at < x.end + gap && at + len + gap > x.start)) continue
        out.push(at)
      }
    }
  }
  return [...new Set(out)].sort((x, y) => x - y)
}
