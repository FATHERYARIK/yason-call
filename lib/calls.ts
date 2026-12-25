import 'server-only'
import { all, insert, one, run, tx, update, writes } from './db'
import { newCode } from './keys'
import { toGuest, toHost } from './letters'
import { wholePhone } from './phone'
import { EMAIL_RE, getDays, getSettings } from './settings'
import { freeSlots, type Busy } from './slots'
import { kickMail } from './smtp'
import { addDays, dateIn, validTz, type Lang } from './time'
import { byName, LANGS, LIMITS, phoneNeeded, type BookingInput, type CallRow, type ErrorCode, type LogRow, type Settings } from './types'

/**
 * Everything that happens to a call. Each change is one transaction: the check, the change, the log and the letters
 * go together or not at all. The page only shows what is free; whether it still is, is decided here.
 */
export class CallError extends Error { constructor(public code: ErrorCode) { super(code) } }
const no = (code: ErrorCode): never => { throw new CallError(code) }

export const callById = (id: number) => one<CallRow>('SELECT * FROM calls WHERE id = ?', [id])
export const callByCode = (code: string) => one<CallRow>('SELECT * FROM calls WHERE code = ?', [code])
const must = (c: CallRow | undefined) => c ?? no('notFound')
export const logOf = (id: number) => all<LogRow>('SELECT * FROM log WHERE callId = ? ORDER BY at, id', [id])
export const note = (callId: number, actor: LogRow['actor'], type: string, data?: object, at = Date.now()) =>
  insert('log', { callId, at, actor, type, data: data ? JSON.stringify(data) : null })

const ACTIVE = `('pending', 'confirmed', 'proposed')`
/** what the calendar is taken by: agreed and requested times, and the new times that were offered */
function busy(now: number, except = 0): Busy[] {
  return all<{ startsAt: number; endsAt: number; proposedAt: number | null }>(`SELECT startsAt, endsAt, proposedAt FROM calls WHERE kind = 'booking' AND status IN ${ACTIVE} AND id != ? AND (endsAt > ? OR proposedAt > ?)`, [except, now - 2 * 864e5, now - 2 * 864e5])
    .flatMap((c) => [{ start: c.startsAt, end: c.endsAt }, ...(c.proposedAt ? [{ start: c.proposedAt, end: c.proposedAt + c.endsAt - c.startsAt }] : [])])
}
export function free(s: Settings, duration: number, o: { from?: number; to?: number; except?: number; now?: number } = {}) {
  const now = o.now ?? Date.now()
  return freeSlots({ rules: s.schedule, days: getDays(addDays(dateIn(new Date(now), s.schedule.tz), -1)), busy: busy(now, o.except), duration, now, from: o.from, to: o.to })
}
/** The same for the public pages, counted once for everyone: with wide hours it is the heaviest thing a stranger can ask for. */
let known = { key: '', by: new Map<number, number[]>() }
export function openTimes(s: Settings, duration: number) {
  const key = `${writes()}:${Math.floor(Date.now() / 15_000)}`
  if (known.key !== key) known = { key, by: new Map() }
  if (!known.by.has(duration)) known.by.set(duration, free(s, duration))
  return known.by.get(duration)!
}
const isFree = (s: Settings, at: number, duration: number, except = 0) => free(s, duration, { from: at, to: at + 1, except }).includes(at)
/** another call at this time: for the host, who may set any hour but should know */
export const clash = (at: number, len: number, except = 0) => busy(Date.now(), except).some((b) => at < b.end && at + len > b.start)

// ── what guests type ──
// control and invisible characters go: some programs take U+0085 or U+2028 for a new line, and a calendar file is made of lines
const line = (v: unknown, max: number) => (typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max + 1) : '')
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.normalize('NFC').replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max) : '')
/**
 * A name goes into a letter to an address the visitor typed: with links in it the form would send spam for free.
 * "J.Smith" is a name and "casino.com" is not, so a dot gets its space instead: the first only gains from it, and no
 * mail program makes a link of the second. The dots of other scripts lead to a site just as well.
 */
const cleanName = (v: unknown) => line(v, LIMITS.name).replace(/[.\u3002\uff0e\uff61](?=[\p{L}\d])/gu, '. ')
const nameOk = (s: string) => s.length >= 2 && s.length <= LIMITS.name && !/:\/|www\.|[<>/\\@]|\d{3}/i.test(s) && /\p{L}/u.test(s)
export function cleanPhone(v: unknown): string {
  const raw = line(v, LIMITS.phone)
  if (!/^\+?[\d\s().-]+$/.test(raw)) return ''
  let d = raw.replace(/\D/g, '')
  if (!raw.startsWith('+') && d.length === 11 && d[0] === '8') d = '7' + d.slice(1) // 8 900… is +7 900…
  if (!raw.startsWith('+') && d.startsWith('00')) d = d.slice(2)
  return wholePhone(d)
}
export const cleanEmail = (v: unknown) => { const e = line(v, LIMITS.email).toLowerCase(); return e.length <= LIMITS.email && EMAIL_RE.test(e) ? e : '' }
/** the mailbox letters really come to: anna+1@ and anna+2@ are one, and Gmail does not look at dots */
export function mailbox(email: string) {
  const at = email.lastIndexOf('@'), name = email.slice(0, Math.max(0, at)).replace(/\+.*$/, ''), host = email.slice(at + 1)
  return at < 0 ? email : /^(gmail|googlemail)\.com$/.test(host) ? `${name.replace(/\./g, '')}@gmail.com` : `${name}@${host}`
}
export const cleanReason = (v: unknown) => text(v, LIMITS.reason)

function checkGuest(s: Settings, i: BookingInput) {
  const f = s.form
  const name = cleanName(i.name), email = cleanEmail(i.email), comment = text(i.comment, LIMITS.comment)
  if (!nameOk(name)) no('name')
  if (!email) no('email')
  const channel = f.channel !== 'off' && f.channels.includes(i.channel) ? i.channel : ''
  if (f.channel === 'required' && !channel) no('channel')
  const needPhone = phoneNeeded(f.phone, channel)
  let phone = channel === 'email' || (f.phone === 'off' && !needPhone) || !line(i.phone, 40) ? '' : cleanPhone(i.phone) || no('phone')
  if (needPhone && !phone) no('phone')
  let handle = byName(channel) ? line(i.handle, LIMITS.handle).slice(0, LIMITS.handle) : ''
  if (channel === 'telegram') handle = handle.replace(/^(?:https?:\/\/)?t\.me\//i, '@').replace(/^@?(?=[a-z]\w{3,31}$)/i, '@')
  // "a name or a number there": a number goes where numbers are kept
  if (!phone && (channel === 'telegram' ? /^\+?[\d\s()-]+$/ : /^\+[\d\s()-]+$/).test(handle) && cleanPhone(handle)) { phone = cleanPhone(handle); handle = '' }
  if (byName(channel) && !handle && !phone) no('handle')
  if (f.comment === 'required' && comment.length < 3) no('comment')
  if (f.consent && i.consent !== true) no('consent')
  return { name, email, phone, channel, handle, comment: f.comment === 'off' ? '' : comment }
}

/**
 * The form writes to an address nobody has proved to be theirs, and every step a guest takes is one more letter. So
 * the steps are counted: ten a day for one mailbox, and a ceiling for the whole service that keeps the mail server's
 * good name even when many machines try at once.
 */
const PER_BOX = 10, ALL_STEPS = 300, ALL_BOOKINGS = 100
function spare(box: string, now: number, type: 'booked' | 'moved') {
  const day = now - 864e5, n = (sql: string, a: (string | number)[]) => one<{ n: number }>(sql, a)!.n
  if (n(`SELECT count(*) n FROM log l JOIN calls c ON c.id = l.callId WHERE c.box = ? AND l.actor = 'guest' AND l.at > ?`, [box, day]) >= PER_BOX) no('many')
  if (n(`SELECT count(*) n FROM log WHERE actor = 'guest' AND at > ?`, [day]) >= ALL_STEPS) no('many')
  if (type === 'booked' && n(`SELECT count(*) n FROM log WHERE type = 'booked' AND at > ?`, [day]) >= ALL_BOOKINGS) no('many')
}

const uniqueCode = () => { for (;;) { const c = newCode(); if (!callByCode(c)) return c } }

export function book(i: BookingInput): CallRow {
  const s = getSettings(), now = Date.now()
  if (!s.schedule.open) no('closed')
  if (typeof i.reqId !== 'string' || !/^[\w-]{16,64}$/.test(i.reqId)) no('invalid')
  const g = checkGuest(s, i)
  const c = tx(() => {
    const again = one<CallRow>('SELECT * FROM calls WHERE reqId = ?', [i.reqId])
    if (again) return again.email === g.email ? again : no('invalid')
    if (!s.schedule.durations.includes(i.duration) || !Number.isSafeInteger(i.start)) no('time')
    // one mailbox: three coming calls and five bookings a day at most, whoever types it
    const box = mailbox(g.email)
    if (one<{ n: number }>(`SELECT count(*) n FROM calls WHERE box = ? AND status IN ${ACTIVE} AND startsAt > ?`, [box, now])!.n >= 3) no('many')
    if (one<{ n: number }>('SELECT count(*) n FROM calls WHERE box = ? AND createdAt > ?', [box, now - 864e5])!.n >= 5) no('many')
    spare(box, now, 'booked')
    if (!isFree(s, i.start, i.duration)) no('taken')
    const manual = s.schedule.confirm === 'manual'
    const id = insert('calls', {
      code: uniqueCode(), reqId: i.reqId, status: manual ? 'pending' : 'confirmed', startsAt: i.start, endsAt: i.start + i.duration * 6e4, ...g, box,
      lang: LANGS.includes(i.lang) ? i.lang : s.brand.langs[0], tz: validTz(i.tz) ? i.tz : s.schedule.tz, seq: manual ? 0 : 1,
      agreedAt: now, seen: 0, consentAt: s.form.consent ? now : null, createdAt: now,
    })
    note(id, 'guest', 'booked')
    const c = callById(id)!
    toGuest(s, c, manual ? 'gReceived' : 'gConfirmed', { now })
    toHost(s, c, manual ? 'hPending' : 'hNew', { now })
    return c
  })
  kickMail()
  return c
}

// ── changes ──
type Patch = Partial<Omit<CallRow, 'id'>>
function change(id: number, fn: (c: CallRow, s: Settings, now: number) => void): CallRow {
  const s = getSettings()
  const c = tx(() => { fn(must(callById(id)), s, Date.now()); return callById(id)! })
  kickMail()
  return c
}
const set = (c: CallRow, p: Patch) => { update('calls', c.id, p as Record<string, never>); return callById(c.id)! }
const live = (c: CallRow, now: number) => { if (!['pending', 'confirmed', 'proposed'].includes(c.status) || c.kind !== 'booking') no('state'); if (Math.max(c.endsAt, c.proposedAt ?? 0) < now) no('past') }

export const confirm = (id: number) => change(id, (c, s, now) => {
  if (c.status !== 'pending') no('state')
  if (c.startsAt < now) no('past')
  const n = set(c, { status: 'confirmed', seq: c.seq + 1, agreedAt: now, seen: 1 })
  note(id, 'host', 'confirmed')
  toGuest(s, n, 'gConfirmed', { now })
})

/** The host offers another time (`ask`), or moves the call at once because it is already agreed. */
export const offer = (id: number, at: number, message: string, ask: boolean) => change(id, (c, s, now) => {
  live(c, now)
  if (!Number.isSafeInteger(at) || at % 6e4 || at < now || at > now + 370 * 864e5) no('past')
  if (at === c.startsAt && (ask || c.status === 'confirmed')) no('time')
  const msg = text(message, LIMITS.reason) || null, len = c.endsAt - c.startsAt
  if (ask && c.email) {
    const n = set(c, { status: 'proposed', proposedAt: at, proposedNote: msg, seen: 1 })
    note(id, 'host', 'proposed', { from: c.startsAt, to: at, message: msg }, now)
    toGuest(s, n, 'gProposed', { now, key: `${now}`, expiresAt: at })
  } else {
    const n = set(c, { status: 'confirmed', startsAt: at, endsAt: at + len, metAt: null, proposedAt: null, proposedNote: msg, seq: c.seq + 1, agreedAt: now, seen: 1 })
    note(id, 'host', 'moved', { from: c.startsAt, to: at, message: msg }, now)
    toGuest(s, n, 'gMoved', { now, was: c.startsAt })
  }
})

export const accept = (id: number) => change(id, (c, s, now) => {
  if (c.status !== 'proposed' || !c.proposedAt) return void no('state')
  if (c.proposedAt < now) no('past')
  const n = set(c, { status: 'confirmed', startsAt: c.proposedAt, endsAt: c.proposedAt + c.endsAt - c.startsAt, metAt: null, proposedAt: null, proposedNote: null, seq: c.seq + 1, agreedAt: now, seen: 0 })
  note(id, 'guest', 'accepted', { from: c.startsAt, to: n.startsAt })
  toGuest(s, n, 'gConfirmed', { now })
  toHost(s, n, 'hAccepted', { now, was: c.startsAt })
})

/** The guest picks another free time. With confirmation by hand the host has to agree to it again. */
export const guestMove = (id: number, at: number) => change(id, (c, s, now) => {
  live(c, now)
  if (!Number.isSafeInteger(at)) no('time')
  if (!s.schedule.open) no('closed')
  if (one<{ n: number }>(`SELECT count(*) n FROM log WHERE callId = ? AND actor = 'guest' AND type = 'moved'`, [id])!.n >= 5) no('many')
  spare(c.box, now, 'moved')
  const len = c.endsAt - c.startsAt
  if (at === c.startsAt && c.status !== 'proposed') no('time')
  if (!isFree(s, at, len / 6e4, id)) no('taken')
  const manual = s.schedule.confirm === 'manual'
  const n = set(c, { status: manual ? 'pending' : 'confirmed', startsAt: at, endsAt: at + len, metAt: null, proposedAt: null, proposedNote: null, seq: c.seq + 1, agreedAt: now, seen: 0 })
  note(id, 'guest', 'moved', { from: c.startsAt, to: at })
  toGuest(s, n, manual ? 'gReceived' : 'gMoved', { now, was: c.startsAt })
  toHost(s, n, manual ? 'hPending' : 'hMoved', { now, was: c.startsAt })
})

export const cancel = (id: number, by: 'guest' | 'host', reason: string) => change(id, (c, s, now) => {
  live(c, now)
  const why = text(reason, LIMITS.reason) || null
  const n = set(c, { status: 'cancelled', cancelledBy: by, cancelReason: why, proposedAt: null, proposedNote: null, seq: c.seq && c.seq + 1, seen: by === 'host' ? 1 : 0 })
  note(id, by, 'cancelled', { reason: why })
  toGuest(s, n, 'gCancelled', { now })
  if (by === 'guest') toHost(s, n, 'hCancelled', { now, reason: why })
})

export type ManualInput = { title: string; name: string; email: string; phone: string; start: number | null; duration: number; lang: Lang; comment: string; tz: string }
/** Made by the host: a room that opens now, or a call at any hour, with an invitation when there is an address. */
export function create(i: ManualInput): CallRow {
  const s = getSettings(), now = Date.now()
  const email = i.email ? cleanEmail(i.email) || no('email') : '', phone = i.phone ? cleanPhone(i.phone) || no('phone') : ''
  const name = line(i.name, LIMITS.name).slice(0, LIMITS.name), title = line(i.title, LIMITS.title).slice(0, LIMITS.title) || null
  const instant = i.start === null, start = i.start ?? now, len = Math.min(480, Math.max(10, Math.round(i.duration) || 30))
  if (!instant && (!Number.isSafeInteger(start) || start < now - 6e4 || start > now + 370 * 864e5)) no('past')
  if (!instant && !name && !title) no('name')
  const c = tx(() => {
    const id = insert('calls', {
      code: uniqueCode(), kind: instant ? 'instant' : 'booking', status: 'confirmed', startsAt: start, endsAt: start + len * 6e4, title, name, email, box: mailbox(email), phone, comment: text(i.comment, LIMITS.comment),
      lang: LANGS.includes(i.lang) ? i.lang : s.brand.langs[0], tz: validTz(i.tz) ? i.tz : s.schedule.tz, seq: 1, agreedAt: now, createdAt: now,
    })
    note(id, 'host', instant ? 'opened' : 'planned')
    const c = callById(id)!
    if (email) toGuest(s, { ...c, name: name || email }, 'gConfirmed', { now })
    return c
  })
  kickMail()
  return c
}

/** The host's word on how it went: the call may have been held by phone. */
export const mark = (id: number, status: 'done' | 'noshow') => change(id, (c, _s, now) => {
  if (!['confirmed', 'done', 'noshow'].includes(c.status) || c.startsAt > now) no('state')
  set(c, { status }); note(id, 'host', status)
})
export const saveNote = (id: number, value: string) => update('calls', id, { note: text(value, 10_000) })
export const setLocked = (id: number, on: boolean) => update('calls', id, { locked: on ? 1 : 0 })
export const markSeen = (id?: number) => (id ? run('UPDATE calls SET seen = 1 WHERE id = ? AND seen = 0', [id]) : run('UPDATE calls SET seen = 1 WHERE seen = 0'))
/** for good, with its letters, log and visits: this is also how a person's data is deleted */
export const remove = (id: number) => run('DELETE FROM calls WHERE id = ?', [id])
