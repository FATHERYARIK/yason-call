import { changePassword, currentUser, type User } from '@/lib/auth'
import { callById, CallError, cancel, clash, confirm, create, free, mark, markSeen, offer, remove, saveNote } from '@/lib/calls'
import { one, run } from '@/lib/db'
import { body, done, fail } from '@/lib/http'
import { seal } from '@/lib/keys'
import { layout } from '@/lib/letters'
import { cleanSection, EMAIL_RE, getSettings, putDay, putSection } from '@/lib/settings'
import { cleanWindows } from '@/lib/slots'
import { kickMail, mailReady, sendLetter, smtpBind } from '@/lib/smtp'
import { isDate, type Lang } from '@/lib/time'
import type { Section, Settings } from '@/lib/types'
import { endForAll } from '@/lib/visits'

/**
 * Everything the owner changes goes through this one door, so the check who is asking is made in one place.
 * An action gets the body of the request and returns the answer; a CallError is an answer too.
 */
type Body = Record<string, unknown>
const str = (v: unknown, max = 5000) => (typeof v === 'string' ? v.slice(0, max) : '')
const id = (b: Body) => { const n = Number(b.id); if (!Number.isSafeInteger(n) || !callById(n)) throw new CallError('notFound'); return n }

const ACTIONS: Record<string, (b: Body, u: User) => unknown | Promise<unknown>> = {
  confirm: (b) => void confirm(id(b)),
  cancel: (b) => void cancel(id(b), 'host', str(b.reason)),
  offer: (b) => {
    const n = id(b), c = callById(n)!, at = Number(b.at)
    if (b.force !== true && clash(at, c.endsAt - c.startsAt, n)) throw new CallError('overlap')
    offer(n, at, str(b.message), b.ask === true)
  },
  create: (b) => {
    const start = b.start === null ? null : Number(b.start), duration = Number(b.duration) || 30
    if (start !== null && b.force !== true && clash(start, duration * 6e4)) throw new CallError('overlap')
    const c = create({ title: str(b.title, 300), name: str(b.name, 300), email: str(b.email, 300), phone: str(b.phone, 60), start, duration, lang: b.lang as Lang, comment: str(b.comment), tz: str(b.tz, 64) })
    return { id: c.id, code: c.code }
  },
  slots: (b) => { const n = Number(b.except) || 0, c = n ? callById(n) : undefined; return free(getSettings(), c ? (c.endsAt - c.startsAt) / 6e4 : Number(b.duration) || 30, { except: n }) },
  end: async (b) => void await endForAll(callById(id(b))!),
  mark: (b) => void mark(id(b), b.status === 'done' ? 'done' : 'noshow'),
  note: (b) => void saveNote(id(b), str(b.text, 20_000)),
  remove: (b) => void remove(id(b)),
  seen: (b) => void markSeen(b.id === undefined ? undefined : id(b)),
  resend: (b) => {
    const m = one<{ id: number }>('SELECT id FROM mails WHERE id = ?', [Number(b.mail) || 0])
    if (!m) throw new CallError('notFound')
    run('UPDATE mails SET sentAt = NULL, failedAt = NULL, error = NULL, attempts = 0, nextAt = ?, expiresAt = max(coalesce(expiresAt, 0), ?) WHERE id = ?', [Date.now(), Date.now() + 36e5, m.id])
    kickMail()
  },
  day: (b) => {
    const windows = b.windows === null ? null : cleanWindows(b.windows)
    if (!isDate(b.date) || (b.windows !== null && !windows)) throw new CallError('invalid')
    putDay(b.date as string, windows)
  },
  settings: (b) => {
    const k = b.section as Section, v = (b.value ?? {}) as Body
    if (!['brand', 'texts', 'schedule', 'form', 'notify', 'room', 'widget', 'smtp'].includes(k)) throw new CallError('invalid')
    if (k === 'smtp') return saveSmtp(v)
    return putSection(k, v)
  },
  test: async (_b, u) => {
    const s = getSettings(), to = [s.notify.email, u.email].find((e) => EMAIL_RE.test(e)), lang = s.brand.langs[0]
    if (!mailReady(s)) throw new CallError('smtp')
    if (!to) throw new CallError('email') // the owner signs in with a plain login and has not said where letters go
    const title = lang === 'ru' ? 'Почта работает' : 'Mail works', text = lang === 'ru' ? 'Это пробное письмо. Письма гостям уйдут так же.' : 'This is a test letter. Letters to guests go the same way.'
    try { await sendLetter(s, { to, subject: title, ...layout(s, { lang, title, preview: text, text: [text], facts: [] }) }) } catch (e) { return Response.json({ ok: false, error: 'smtp', detail: String((e as Error).message ?? e).slice(0, 300) }, { status: 502 }) }
    return { to }
  },
  password: async (b, u) => { const e = await changePassword(u, str(b.old, 600), str(b.next, 600)); if (e) throw new CallError(e) },
}

/** The password is sealed for this very server and login. Another server needs it typed again: it is never sent elsewhere. */
function saveSmtp(v: Body) {
  const had = getSettings().smtp, next = cleanSection('smtp', { ...v, pass: '' }, had) as Settings['smtp'], typed = str(v.pass, 500)
  if (typed) next.pass = seal(typed, smtpBind(next))
  else if (had.pass && next.host && next.user) { if (smtpBind(had) !== smtpBind(next)) throw new CallError('password'); next.pass = had.pass }
  putSection('smtp', next)
}

export async function POST(req: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params, u = await currentUser()
  if (!u) return fail('auth')
  const b = await body(req, 60_000), fn = Object.hasOwn(ACTIONS, action) ? ACTIONS[action] : undefined
  if (!b || !fn) return fail('invalid')
  try {
    const r = await fn(b, u)
    return r instanceof Response ? r : done(r ?? null)
  } catch (e) {
    if (e instanceof CallError) return fail(e.code)
    console.error(`[admin ${action}]`, e)
    return fail('server')
  }
}
