import 'server-only'
import { hasUser } from './auth'
import { all, one } from './db'
import { livekitReady } from './env'
import { googleLink, manageUrl, roomUrl } from './letters'
import { rooms } from './livekit'
import { free, logOf } from './calls'
import { DEFAULTS, getSettings } from './settings'
import { mailReady } from './smtp'
import type { CallRow, CallStatus, Settings } from './types'
import { liveNow, type PersonRow, type VisitRow } from './visits'

/** What the owner's pages show. Rows are copied into plain objects: they go to the browser. */
export type CallItem = Pick<CallRow, 'id' | 'code' | 'kind' | 'status' | 'startsAt' | 'endsAt' | 'proposedAt' | 'name' | 'title' | 'email' | 'phone' | 'channel' | 'handle' | 'comment'> & { fresh: boolean; live: { people: number; since: number } | null; talked: number }
type Live = Map<number, { people: number; since: number }>
const liveMap = (): Live => new Map(liveNow().map((l) => [l.callId, { people: l.hosts + l.guests, since: l.since }]))
const item = (c: CallRow & { talked?: number | null }, live: Live): CallItem => ({
  id: c.id, code: c.code, kind: c.kind, status: c.status, startsAt: c.startsAt, endsAt: c.endsAt, proposedAt: c.proposedAt, name: c.name, title: c.title, email: c.email, phone: c.phone, channel: c.channel, handle: c.handle, comment: c.comment,
  fresh: !c.seen, live: live.get(c.id) ?? null, talked: c.talked ?? 0,
})

export function overview(now = Date.now()) {
  const live = liveMap()
  const list = all<CallRow>(`SELECT * FROM calls WHERE status IN ('pending', 'proposed') OR (status = 'confirmed' AND (endsAt > ? OR kind = 'instant')) OR id IN (SELECT callId FROM visits WHERE endedAt IS NULL) ORDER BY startsAt LIMIT 300`, [now - 30 * 6e4]).map((c) => item(c, live))
  return {
    live: list.filter((c) => c.live || (c.kind === 'instant' && c.status === 'confirmed')), answer: list.filter((c) => c.status === 'pending' && !c.live),
    waiting: list.filter((c) => c.status === 'proposed' && !c.live), next: list.filter((c) => c.status === 'confirmed' && c.kind === 'booking' && !c.live),
  }
}
/** the number at "Calls" in the menu: requests to answer, and news not looked at yet */
export const attention = () => one<{ n: number }>(`SELECT count(*) n FROM calls WHERE status = 'pending' OR seen = 0`)!.n

export const PAGE = 30
export function history(o: { q: string; status: string; page: number }) {
  const where = [`(status IN ('done', 'noshow', 'cancelled'))`], args: (string | number)[] = []
  if (['done', 'noshow', 'cancelled'].includes(o.status)) { where.push('status = ?'); args.push(o.status) }
  for (const w of o.q.toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean).slice(0, 6)) {
    const digits = w.replace(/\D/g, '')
    where.push(`(instr(fold(name || ' ' || coalesce(title, '') || ' ' || email || ' ' || handle || ' ' || comment || ' ' || note), ?) > 0${digits.length > 3 ? ' OR instr(phone, ?) > 0' : ''})`)
    args.push(w); if (digits.length > 3) args.push(digits)
  }
  const sql = where.join(' AND '), total = one<{ n: number }>(`SELECT count(*) n FROM calls WHERE ${sql}`, args)!.n, live: Live = new Map()
  const rows = all<CallRow & { talked: number | null }>(`SELECT *, CASE WHEN metAt IS NOT NULL THEN (SELECT sum(endedAt - startedAt) FROM visits v WHERE v.callId = calls.id) END talked FROM calls WHERE ${sql} ORDER BY startsAt DESC, id DESC LIMIT ? OFFSET ?`, [...args, PAGE, (o.page - 1) * PAGE])
  return { total, pages: Math.max(1, Math.ceil(total / PAGE)), items: rows.map((c) => item(c, live)) }
}

export type MailItem = { id: number; kind: string; recipient: string; createdAt: number; sentAt: number | null; failedAt: number | null; error: string | null }
export type CardView = CallItem & {
  lang: CallRow['lang']; tz: string; note: string; proposedNote: string | null; cancelReason: string | null; cancelledBy: CallRow['cancelledBy']; createdAt: number; room: string; manage: string; google: string
  log: { id: number; at: number; actor: string; type: string; data: { from?: number; to?: number; message?: string | null; reason?: string | null } | null }[]
  visits: { id: number; startedAt: number; endedAt: number | null; people: { id: number; name: string; host: boolean; joinedAt: number; leftAt: number | null }[] }[]; mails: MailItem[]
}
export function card(id: number): CardView | null {
  const c = one<CallRow>('SELECT * FROM calls WHERE id = ?', [id])
  if (!c) return null
  const parse = (s: string | null) => { try { return s ? JSON.parse(s) : null } catch { return null } }
  return {
    ...item(c, liveMap()), lang: c.lang, tz: c.tz, note: c.note, proposedNote: c.proposedNote, cancelReason: c.cancelReason, cancelledBy: c.cancelledBy, createdAt: c.createdAt, room: roomUrl(c), manage: c.kind === 'booking' ? manageUrl(c) : '', google: c.kind === 'booking' && c.status === 'confirmed' ? googleLink(getSettings(), c, false) : '',
    log: logOf(id).map((l) => ({ id: l.id, at: l.at, actor: l.actor, type: l.type, data: parse(l.data) })),
    visits: all<VisitRow>('SELECT * FROM visits WHERE callId = ? ORDER BY startedAt', [id]).map((v) => ({
      id: v.id, startedAt: v.startedAt, endedAt: v.endedAt,
      people: all<PersonRow>('SELECT * FROM people WHERE visitId = ? ORDER BY joinedAt', [v.id]).map((p) => ({ id: p.id, name: p.name, host: !!p.host, joinedAt: p.joinedAt, leftAt: p.leftAt })),
    })),
    mails: all<MailItem>('SELECT id, kind, recipient, createdAt, sentAt, failedAt, error FROM mails WHERE callId = ? ORDER BY id DESC LIMIT 50', [id]).map((m) => ({ ...m })),
  }
}

/** The settings for the owner's forms: without the SMTP password, only whether there is one. */
export type AdminSettings = Omit<Settings, 'smtp'> & { smtp: Omit<Settings['smtp'], 'pass'> & { hasPass: boolean } }
export const adminSettings = (s: Settings): AdminSettings => { const { pass, ...smtp } = s.smtp; return { ...s, smtp: { ...smtp, hasPass: !!pass } } }

const g = globalThis as unknown as { __video?: { at: number; ok: Promise<boolean> } }
/** whether LiveKit answers with our keys; asked at most twice a minute */
export function videoWorks() {
  if (!livekitReady()) return Promise.resolve(false)
  if (!g.__video || Date.now() - g.__video.at > 30_000) g.__video = { at: Date.now(), ok: rooms().listRooms(['-']).then(() => true, () => false) }
  return g.__video.ok
}
/** the steps before the first booking */
export async function readiness(s: Settings) {
  return { brand: s.brand.name !== 'Yason Call', schedule: s.schedule.open || JSON.stringify(s.schedule.weekly) !== JSON.stringify(DEFAULTS.schedule.weekly) || !!one('SELECT 1 FROM days LIMIT 1'), mail: mailReady(s) && !!s.notify.email, video: await videoWorks(), open: s.schedule.open }
}
export const freeCount = (s: Settings) => (s.schedule.open ? free(s, s.schedule.durations[0]).length : 0)
export const isStatus = (v: string): v is CallStatus => ['done', 'noshow', 'cancelled'].includes(v)
export { hasUser }
