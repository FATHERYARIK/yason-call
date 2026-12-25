import 'server-only'
import { all, one, run } from './db'
import { cleanWindows, type Weekly, type Window } from './slots'
import { publicDict } from '@/locales/public'
import { isDate, setFormats, validTz, type Lang } from './time'
import { CHANNELS, LANGS, LIMITS, type Channel, type Need, type Section, type Settings } from './types'

const WORKDAY: Window[] = [['10:00', '18:00']]
export const DEFAULTS: Settings = {
  brand: { name: 'Yason Call', accent: '#4268ba', theme: 'auto', langs: ['en', 'ru'], site: '', logo: '', logoDark: '', photo: '', icon: '', share: '', clock: '24', week: 1 },
  texts: Object.fromEntries(LANGS.map((l) => [l, { host: '', role: '', title: publicDict[l].heading, intro: publicDict[l].intro, topics: [], privacy: '' }])) as unknown as Settings['texts'],
  schedule: {
    open: false, tz: 'UTC', weekly: { 1: WORKDAY, 2: WORKDAY, 3: WORKDAY, 4: WORKDAY, 5: WORKDAY, 6: [], 7: [] },
    durations: [30], step: 30, buffer: 15, notice: 4, horizon: 30, perDay: 0, confirm: 'auto',
  },
  form: { phone: 'required', channel: 'required', comment: 'required', channels: ['telegram', 'whatsapp', 'phone', 'email'], consent: true, privacyUrl: '' },
  notify: { email: '', guestDay: true, guestHour: true, hostMinutes: 15 },
  room: { maxPeople: 10 },
  widget: { sites: [] },
  smtp: { host: '', port: 465, secure: true, user: '', pass: '', from: '' },
}

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const int = (v: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(v)); return v !== null && v !== '' && Number.isFinite(n) && n >= min && n <= max ? n : d }
const str = (v: unknown, max: number, d: string) => (typeof v === 'string' ? v.replace(/\0/g, '').trim().slice(0, max) : d)
const pick = <T,>(v: unknown, from: readonly T[], d: T) => (from.includes(v as T) ? (v as T) : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
export const EMAIL_RE = /^[^\s@<>()"'`,;:\\]+@[a-z0-9а-яё.-]+\.[a-zа-яё0-9-]{2,}$/i
export const HOST_RE = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i
const FILE_RE = /^[a-z0-9-]+\.(svg|webp|png|jpg)$/
const NEEDS: Need[] = ['required', 'optional', 'off']
export const webUrl = (v: unknown, d = '') => {
  const s = str(v, 300, d)
  if (!s) return ''
  try { const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); return /^https?:$/.test(u.protocol) ? u.href : d } catch { return d }
}
const list = <T,>(v: unknown, from: readonly T[], d: T[]) => { const l = Array.isArray(v) ? [...new Set(v)].filter((x) => from.includes(x as T)) as T[] : []; return l.length ? l : d }

/** Whatever is stored or sent comes out whole and within bounds: a broken field keeps its old value. */
const CLEAN: { [K in Section]: (o: Raw, b: Settings[K]) => Settings[K] } = {
  brand: (o, b) => ({
    name: str(o.name, 60, b.name) || b.name,
    accent: typeof o.accent === 'string' && /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent.toLowerCase() : b.accent,
    theme: pick(o.theme, ['auto', 'light', 'dark'] as const, b.theme),
    langs: list<Lang>(o.langs, LANGS, b.langs),
    site: webUrl(o.site, b.site),
    logo: file(o.logo, b.logo), logoDark: file(o.logoDark, b.logoDark), photo: file(o.photo, b.photo), icon: file(o.icon, b.icon), share: file(o.share, b.share),
    clock: pick(o.clock, ['24', '12'] as const, b.clock), week: pick(Number(o.week), [1, 7] as const, b.week),
  }),
  texts: (o, b) => Object.fromEntries(LANGS.map((l) => {
    const t = obj(o[l]), d = b[l]
    return [l, { host: str(t.host, 80, d.host), role: str(t.role, 120, d.role), title: str(t.title, 100, d.title) || DEFAULTS.texts[l].title, intro: str(t.intro, 600, d.intro), topics: Array.isArray(t.topics) ? t.topics.map((x) => str(x, 40, '')).filter((x, i, l) => x && l.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 8) : d.topics, privacy: str(t.privacy, LIMITS.privacy, d.privacy) }]
  })) as Settings['texts'],
  schedule: (o, b) => {
    const weekly: Weekly = {}, w = obj(o.weekly)
    for (let d = 1; d <= 7; d++) weekly[d] = (d in w ? cleanWindows(w[d]) : null) ?? b.weekly[d] ?? []
    const durations = Array.isArray(o.durations) ? [...new Set(o.durations.map(Number))].filter((n) => Number.isInteger(n) && n >= 10 && n <= 240).sort((x, y) => x - y).slice(0, 4) : []
    return {
      open: bool(o.open, b.open), tz: validTz(o.tz) ? o.tz : b.tz, weekly,
      durations: durations.length ? durations : b.durations,
      step: pick(Number(o.step), [10, 15, 20, 30, 45, 60], b.step),
      buffer: int(o.buffer, 0, 120, b.buffer), notice: int(o.notice, 0, 168, b.notice), horizon: int(o.horizon, 1, 180, b.horizon), perDay: int(o.perDay, 0, 30, b.perDay),
      confirm: pick(o.confirm, ['auto', 'manual'] as const, b.confirm),
    }
  },
  form: (o, b) => ({
    phone: pick(o.phone, NEEDS, b.phone), channel: pick(o.channel, NEEDS, b.channel), comment: pick(o.comment, NEEDS, b.comment),
    channels: channels(o.channels, b.channels), consent: bool(o.consent, b.consent), privacyUrl: webUrl(o.privacyUrl, b.privacyUrl),
  }),
  notify: (o, b) => ({
    email: typeof o.email === 'string' && EMAIL_RE.test(o.email.trim()) ? o.email.trim().slice(0, 254) : b.email,
    guestDay: bool(o.guestDay, b.guestDay), guestHour: bool(o.guestHour, b.guestHour), hostMinutes: pick(Number(o.hostMinutes), [0, 5, 10, 15, 30, 60], b.hostMinutes),
  }),
  room: (o, b) => ({ maxPeople: int(o.maxPeople, 2, 20, b.maxPeople) }),
  widget: (o, b) => ({
    sites: Array.isArray(o.sites)
      ? [...new Set(o.sites.map((s) => { try { const u = new URL(/^https?:\/\//i.test(String(s)) ? String(s) : `https://${s}`); return /^https?:\/\/[a-z0-9.*-]+(:\d+)?$/.test(u.origin) ? u.origin : '' } catch { return '' } }).filter(Boolean))].slice(0, 30)
      : b.sites,
  }),
  smtp: (o, b) => ({
    host: typeof o.host === 'string' && (o.host === '' || HOST_RE.test(o.host.trim())) ? o.host.trim().slice(0, 200) : b.host,
    port: int(o.port, 1, 65535, b.port), secure: bool(o.secure, b.secure), user: str(o.user, 254, b.user),
    pass: typeof o.pass === 'string' ? o.pass.slice(0, 2000) : b.pass,
    from: typeof o.from === 'string' && (o.from === '' || EMAIL_RE.test(o.from.trim())) ? o.from.trim().slice(0, 254) : b.from,
  }),
}
/** the ready ones in their order, then the owner's own */
function channels(v: unknown, d: Channel[]): Channel[] {
  if (!Array.isArray(v)) return d
  const known: Channel[] = CHANNELS.filter((c) => v.includes(c)), taken = new Set([...CHANNELS, ...LANGS.flatMap((l) => Object.values(publicDict[l].channel))].map((x) => x.toLowerCase()))
  const own = v.map((x) => str(x, LIMITS.channel, '').replace(/[<>\s]+/g, ' ').trim()).filter((x) => { const k = x.toLowerCase(), ok = /\p{L}/u.test(x) && !taken.has(k); taken.add(k); return ok }).slice(0, LIMITS.ownChannels)
  return known.length + own.length ? [...known, ...own] : d
}
function file(v: unknown, d: string) { return typeof v === 'string' && (v === '' || FILE_RE.test(v)) ? v : d }

export const cleanSection = <K extends Section>(k: K, raw: unknown, base: Settings[K] = DEFAULTS[k]) => CLEAN[k](obj(raw), base)

export function getSettings(): Settings {
  const stored = new Map(all<{ key: string; value: string }>('SELECT key, value FROM settings').map((r) => [r.key, r.value]))
  const read = <K extends Section>(k: K) => { try { return cleanSection(k, JSON.parse(stored.get(k) ?? '{}')) } catch { return DEFAULTS[k] } }
  const s = Object.fromEntries((Object.keys(DEFAULTS) as Section[]).map((k) => [k, read(k)])) as Settings
  setFormats(s.brand)
  return s
}
export function putSection<K extends Section>(k: K, raw: unknown) {
  const next = cleanSection(k, raw, getSettings()[k])
  run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [k, JSON.stringify(next)])
  return next
}

/** Dates with their own hours, from a date on. */
export function getDays(from: string): Map<string, Window[]> {
  const read = (s: string) => { try { return cleanWindows(JSON.parse(s)) ?? [] } catch { return [] } }
  return new Map(all<{ date: string; windows: string }>('SELECT date, windows FROM days WHERE date >= ? ORDER BY date LIMIT 400', [from]).map((r) => [r.date, read(r.windows)]))
}
/** null = back to the weekly hours */
export function putDay(date: string, windows: Window[] | null) {
  if (!isDate(date)) return
  if (windows === null) run('DELETE FROM days WHERE date = ?', [date])
  else run('INSERT INTO days (date, windows) VALUES (?, ?) ON CONFLICT (date) DO UPDATE SET windows = excluded.windows', [date, JSON.stringify(windows)])
}
export const hasDay = (date: string) => !!one('SELECT 1 FROM days WHERE date = ?', [date])
