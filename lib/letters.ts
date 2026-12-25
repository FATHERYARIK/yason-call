import 'server-only'
import { mailDict } from '@/locales/mail'
import { publicDict } from '@/locales/public'
import { run } from './db'
import { APP_URL } from './env'
import { ics, type Ics } from './ics'
import { manageKey } from './keys'
import { linkOnWhite, onAccent } from './color'
import { showPhone } from './phone'
import { senderAddress } from './smtp'
import { cap, dayWords, lengthWords, shortWords, timeIn, tzWords, type Lang } from './time'
import { channelName, type CallRow, type SaveLinks, type Settings } from './types'

export type GuestLetter = 'gReceived' | 'gConfirmed' | 'gMoved' | 'gProposed' | 'gNudge' | 'gCancelled' | 'gExpired' | 'gDay' | 'gHour'
export type HostLetter = 'hNew' | 'hPending' | 'hAccepted' | 'hMoved' | 'hCancelled' | 'hExpired' | 'hWaiting' | 'hSoon'
type Extra = { was?: number; reason?: string | null; key?: string; expiresAt?: number; now: number }

const h = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const roomUrl = (c: Pick<CallRow, 'code'>) => `${APP_URL}/r/${c.code}`
export const manageUrl = (c: Pick<CallRow, 'code'>) => `${APP_URL}/b/${manageKey(c.code)}`
export const hostName = (s: Settings, lang: Lang) => s.texts[lang].host || s.texts[s.brand.langs[0]].host || s.brand.name

type Page = { lang: Lang; title: string; preview: string; text: string[]; facts: [string, string][]; quote?: [string, string]; button?: [string, string]; link?: [string, string]; foot?: string; auto?: boolean }

/** A letter that every mail program shows the same: tables, inline styles, a plain text twin. */
export function layout(s: Settings, p: Page) {
  const d = mailDict[p.lang], a = s.brand.accent, font = "font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif"
  const logo = s.brand.logo ? `<img src="${APP_URL}/files/${s.brand.logo.replace(/\.\w+$/, '')}-mail.png" alt="${h(s.brand.name)}" height="32" style="display:block;height:32px;width:auto;border:0">` : `<span style="${font};font-size:16px;font-weight:700;color:#1b1d24">${h(s.brand.name)}</span>`
  const html = `<!doctype html><html lang="${p.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${h(p.title)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f7"><div style="display:none;max-height:0;overflow:hidden">${h(p.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f7"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 8px 20px">${logo}</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e3e5eb;border-radius:20px;padding:32px 28px">
<h1 style="margin:0 0 12px;${font};font-size:22px;line-height:1.3;font-weight:700;color:#1b1d24">${h(p.title)}</h1>
${p.text.map((t) => `<p style="margin:0 0 16px;${font};font-size:16px;line-height:1.55;color:#454954">${h(t)}</p>`).join('')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 0;border-top:1px solid #e3e5eb">${p.facts.map(([k, v]) => `<tr><td valign="top" style="padding:12px 16px 12px 0;border-bottom:1px solid #e3e5eb;${font};font-size:14px;line-height:1.5;color:#6a6f7d;width:120px">${h(k)}</td><td valign="top" style="padding:12px 0;border-bottom:1px solid #e3e5eb;${font};font-size:15px;line-height:1.5;font-weight:600;color:#1b1d24">${h(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>
${p.quote ? `<div style="margin:20px 0 0;padding:14px 18px;background:#f3f4f7;border-radius:14px;${font};font-size:15px;line-height:1.55;color:#1b1d24"><span style="display:block;margin-bottom:4px;font-size:13px;color:#6a6f7d">${h(p.quote[0])}</span>${h(p.quote[1]).replace(/\n/g, '<br>')}</div>` : ''}
${p.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 0"><tr><td style="background:${a};border-radius:99px"><a href="${h(p.button[1])}" style="display:inline-block;padding:14px 28px;${font};font-size:16px;font-weight:600;color:${onAccent(a)};text-decoration:none">${h(p.button[0])}</a></td></tr></table>` : ''}
${p.link ? `<p style="margin:16px 0 0;${font};font-size:15px"><a href="${h(p.link[1])}" style="color:${linkOnWhite(a)}">${h(p.link[0])}</a></p>` : ''}
${p.foot ? `<p style="margin:20px 0 0;${font};font-size:14px;line-height:1.5;color:#6a6f7d">${h(p.foot)}</p>` : ''}
</td></tr>
<tr><td style="padding:20px 8px 0;${font};font-size:13px;line-height:1.5;color:#6a6f7d">${p.button ? `${h(d.fallback)}<br><a href="${h(p.button[1])}" style="color:#6a6f7d;word-break:break-all">${h(p.button[1])}</a><br><br>` : ''}${p.auto ? `${h(d.auto)}<br>` : ''}${h(s.brand.name)}</td></tr>
</table></td></tr></table></body></html>`
  const text = [p.title, '', ...p.text.flatMap((t) => [t, '']), ...p.facts.map(([k, v]) => `${k}: ${v}`), ...(p.quote ? ['', `${p.quote[0]}: ${p.quote[1]}`] : []),
    ...(p.button ? ['', `${p.button[0]}: ${p.button[1]}`] : []), ...(p.link ? [`${p.link[0]}: ${p.link[1]}`] : []), ...(p.foot ? ['', p.foot] : []), '', s.brand.name].join('\n')
  return { html, text }
}

const span = (from: number, to: number, tz: string, lang: Lang) => `${cap(dayWords(new Date(from), tz, lang))}\n${timeIn(new Date(from), tz)}–${timeIn(new Date(to), tz)} (${tzWords(tz, lang, new Date(from))})`

function store(c: CallRow, kind: string, to: string, subject: string, body: { html: string; text: string }, x: Extra, cal?: Ics) {
  if (!to) return
  run(`INSERT INTO mails (callId, key, kind, recipient, subject, html, body, ics, icsMethod, expiresAt, nextAt, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING`,
    [c.id, `${kind}:${c.id}:${x.key ?? `${c.seq}:${c.proposedAt ?? c.startsAt}`}`, kind, to, subject.replace(/[\r\n]+/g, ' ').slice(0, 250), body.html, body.text, cal ? ics(cal) : null, cal?.method ?? null, x.expiresAt ?? x.now + 3 * 864e5, x.now, x.now])
}

export function calendarEvent(s: Settings, c: CallRow, method: Ics['method'], now: number, forGuest = true): Ics {
  const lang = forGuest ? c.lang : s.brand.langs[0], d = mailDict[lang], host = hostName(s, lang)
  // saved before the host has answered: the event says so and leads to the booking's page, the room is not promised yet
  const waiting = forGuest && c.status === 'pending'
  return {
    method, uid: `call-${c.code}@${new URL(APP_URL).hostname}`, seq: c.seq, start: c.startsAt, end: c.endsAt, stamp: now,
    title: `${d.event(forGuest ? host : c.name || c.title || '')}${waiting ? ` (${d.unconfirmed})` : ''}`, tentative: waiting,
    text: waiting ? `${d.state}: ${manageUrl(c)}` : forGuest ? `${d.join}: ${roomUrl(c)}\n${d.manage}: ${manageUrl(c)}` : `${d.join}: ${roomUrl(c)}\n${c.comment}`,
    url: waiting ? manageUrl(c) : roomUrl(c), organizer: { name: host, email: senderAddress(s) || 'noreply@localhost' },
    attendee: c.email ? { name: c.name, email: c.email } : undefined,
  }
}

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '')
export function googleLink(s: Settings, c: CallRow, forGuest = true) {
  const e = calendarEvent(s, c, 'PUBLISH', 0, forGuest)
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${stamp(e.start)}/${stamp(e.end)}`, details: e.text, location: e.url })}`
}
export const saveLinks = (s: Settings, c: CallRow): SaveLinks => ({ page: manageUrl(c), google: googleLink(s, c), file: `/api/calendar/${manageKey(c.code)}` })

/** To the guest, in their language and time zone. What they typed is not repeated: the form must not be a way to send texts to strangers. */
export function toGuest(s: Settings, c: CallRow, kind: GuestLetter, x: Extra) {
  const d = mailDict[c.lang], t = d[kind] as { subject: (w: string) => string; title: string; text: string; accept?: string; again?: string }
  const proposal = (kind === 'gProposed' || kind === 'gNudge') && c.proposedAt
  const at = proposal ? c.proposedAt! : c.startsAt, len = c.endsAt - c.startsAt
  const dead = kind === 'gCancelled' || kind === 'gExpired', live = !dead && !proposal && kind !== 'gReceived'
  const facts: [string, string][] = [
    ...(proposal ? [[d.was, shortWords(new Date(c.startsAt), c.tz, c.lang)] as [string, string]] : x.was ? [[d.was, shortWords(new Date(x.was), c.tz, c.lang)] as [string, string]] : []),
    [proposal ? d.offered : d.when, span(at, at + len, c.tz, c.lang)], [d.length, lengthWords(len / 6e4, c.lang)],
  ]
  const note = kind === 'gProposed' || kind === 'gMoved' ? c.proposedNote : kind === 'gCancelled' && c.cancelledBy === 'host' ? c.cancelReason : null
  const page = layout(s, {
    lang: c.lang, title: t.title, preview: span(at, at + len, c.tz, c.lang).replaceAll('\n', ', '), text: [d.hello(c.name), t.text], facts,
    quote: note ? [d.message, note] : undefined,
    button: dead ? [t.again!, APP_URL] : live ? [d.join, roomUrl(c)] : [t.accept ?? d.manage, manageUrl(c)],
    link: live ? [d.manage, manageUrl(c)] : undefined, foot: live ? d.roomHint : undefined, auto: true,
  })
  const cal = kind === 'gConfirmed' || kind === 'gMoved' ? calendarEvent(s, c, 'REQUEST', x.now) : kind === 'gCancelled' && c.seq > 0 ? calendarEvent(s, c, 'CANCEL', x.now) : undefined
  store(c, kind, c.email, t.subject(shortWords(new Date(at), c.tz, c.lang)), page, x, cal)
}

/** To the host: who, when, what about, with everything needed to get in touch. */
export function toHost(s: Settings, c: CallRow, kind: HostLetter, x: Extra) {
  const lang = s.brand.langs[0], tz = s.schedule.tz, d = mailDict[lang], t = d[kind]
  const who = c.name || c.title || '?'
  const facts: [string, string][] = [
    ...(x.was ? [[d.was, shortWords(new Date(x.was), tz, lang)] as [string, string]] : []),
    [d.when, span(c.startsAt, c.endsAt, tz, lang)], [d.name, who],
    ...([[d.email, c.email], [d.phone, showPhone(c.phone)], [d.reach, c.channel ? [channelName(c.channel, publicDict[lang].channel), c.handle].filter(Boolean).join(', ') : '']] as [string, string][]).filter(([, v]) => v),
  ]
  const soon = kind === 'hWaiting' || kind === 'hSoon'
  const page = layout(s, {
    lang, title: t.title, preview: `${who}, ${shortWords(new Date(c.startsAt), tz, lang)}`, text: [], facts,
    quote: x.reason ? [d.reason, x.reason] : c.comment ? [d.topic, c.comment] : undefined,
    button: soon ? [d.join, roomUrl(c)] : [d.open, `${APP_URL}/admin/calls/${c.id}`],
  })
  const cal = c.status === 'confirmed' && (kind === 'hNew' || kind === 'hAccepted' || kind === 'hMoved') ? calendarEvent(s, c, 'PUBLISH', x.now, false) : undefined
  store(c, kind, s.notify.email, t.subject(who, shortWords(new Date(c.startsAt), tz, lang)), page, x, cal)
}
