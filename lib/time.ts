/**
 * Time zones without a library: Intl knows every zone and its clock changes. Shared by the server (free times,
 * letters) and the browser (the booking page, the admin). Dates are "YYYY-MM-DD", times "HH:MM", moments Date/ISO.
 */
export type Lang = 'ru' | 'en'

const fmtCache = new Map<string, Intl.DateTimeFormat>()
function fmt(locale: string, opts: Intl.DateTimeFormatOptions) {
  const key = locale + JSON.stringify(opts)
  let f = fmtCache.get(key)
  if (!f) fmtCache.set(key, (f = new Intl.DateTimeFormat(locale, opts)))
  return f
}

export function validTz(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The wall clock in a zone at a moment. */
export function wall(at: Date, tz: string) {
  const p: Record<string, string> = {}
  for (const x of fmt('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at)) p[x.type] = x.value
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}`, y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second }
}
export const dateIn = (at: Date, tz: string) => wall(at, tz).date

/** Minutes the zone is ahead of UTC at a moment. */
export function offsetMin(at: Date, tz: string) {
  const w = wall(at, tz)
  return Math.round((Date.UTC(w.y, w.m - 1, w.d, w.h, w.min, w.s) - Math.floor(at.getTime() / 1000) * 1000) / 60000)
}

/**
 * The moment when a zone's clock shows this date and time (minutes from midnight; 1440 = the next midnight).
 * null when the clock never shows it: the hour skipped when summer time begins. An hour that comes twice (summer
 * time ends) gives the first of the two.
 */
export function zoned(date: string, minutes: number, tz: string): Date | null {
  const [y, m, d] = date.split('-').map(Number)
  const guess = Date.UTC(y, m - 1, d, 0, minutes)
  const offs = new Set([offsetMin(new Date(guess - 864e5), tz), offsetMin(new Date(guess + 864e5), tz)])
  const hits = [...offs].map((o) => guess - o * 60000).filter((t) => offsetMin(new Date(t), tz) * 60000 === guess - t)
  return hits.length ? new Date(Math.min(...hits)) : null
}

/** A calendar date moved by n days. */
export function addDays(date: string, n: number) {
  const t = new Date(date + 'T00:00:00Z')
  t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}
/** 1 = Monday … 7 = Sunday */
export const weekday = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay() || 7
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s

export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const toTime = (n: number) => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`

// ── words ────────────────────────────────────────────────────────────
const loc = (l: Lang) => (l === 'ru' ? 'ru-RU' : 'en-GB')
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export const timeIn = (at: Date, tz: string) => wall(at, tz).time
/** "пятница, 26 декабря" / "Friday, 26 December"; the year is added when it is not this year's */
export function dayWords(at: Date, tz: string, lang: Lang, now = new Date()) {
  const other = wall(at, tz).y !== wall(now, tz).y
  return fmt(loc(lang), { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long', ...(other ? { year: 'numeric' as const } : {}) }).format(at)
}
/** "26 декабря, 15:00" */
export const shortWords = (at: Date, tz: string, lang: Lang) => `${fmt(loc(lang), { timeZone: tz, day: 'numeric', month: 'long' }).format(at)}, ${timeIn(at, tz)}`
/** a plain calendar date in words, whatever the zone */
export const dateWords = (date: string, lang: Lang, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => fmt(loc(lang), { timeZone: 'UTC', ...opts }).format(new Date(date + 'T12:00:00Z')).replace(/\s?г\.$/, '')

export function gmt(at: Date, tz: string) {
  const o = offsetMin(at, tz), a = Math.abs(o)
  return `GMT${o < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + pad(a % 60) : ''}`
}
/** city names people recognise, for the zones most visitors come from; the rest take the name of the zone itself */
const CITY: Record<string, [string, string]> = {
  'Europe/Moscow': ['Москва', 'Moscow'], 'Europe/Kaliningrad': ['Калининград', 'Kaliningrad'], 'Europe/Samara': ['Самара', 'Samara'], 'Europe/Volgograd': ['Волгоград', 'Volgograd'],
  'Europe/Saratov': ['Саратов', 'Saratov'], 'Europe/Astrakhan': ['Астрахань', 'Astrakhan'], 'Europe/Ulyanovsk': ['Ульяновск', 'Ulyanovsk'], 'Europe/Kirov': ['Киров', 'Kirov'], 'Europe/Simferopol': ['Симферополь', 'Simferopol'],
  'Asia/Yekaterinburg': ['Екатеринбург', 'Yekaterinburg'], 'Asia/Omsk': ['Омск', 'Omsk'], 'Asia/Novosibirsk': ['Новосибирск', 'Novosibirsk'], 'Asia/Barnaul': ['Барнаул', 'Barnaul'], 'Asia/Tomsk': ['Томск', 'Tomsk'],
  'Asia/Krasnoyarsk': ['Красноярск', 'Krasnoyarsk'], 'Asia/Novokuznetsk': ['Новокузнецк', 'Novokuznetsk'], 'Asia/Irkutsk': ['Иркутск', 'Irkutsk'], 'Asia/Chita': ['Чита', 'Chita'], 'Asia/Yakutsk': ['Якутск', 'Yakutsk'],
  'Asia/Vladivostok': ['Владивосток', 'Vladivostok'], 'Asia/Sakhalin': ['Южно-Сахалинск', 'Sakhalin'], 'Asia/Magadan': ['Магадан', 'Magadan'], 'Asia/Kamchatka': ['Камчатка', 'Kamchatka'],
  'Europe/Chisinau': ['Кишинёв', 'Chisinau'], 'Europe/Kyiv': ['Киев', 'Kyiv'], 'Europe/Kiev': ['Киев', 'Kyiv'], 'Europe/Minsk': ['Минск', 'Minsk'], 'Europe/Bucharest': ['Бухарест', 'Bucharest'], 'Europe/Riga': ['Рига', 'Riga'],
  'Europe/Vilnius': ['Вильнюс', 'Vilnius'], 'Europe/Tallinn': ['Таллин', 'Tallinn'], 'Europe/Warsaw': ['Варшава', 'Warsaw'], 'Europe/Berlin': ['Берлин', 'Berlin'], 'Europe/Paris': ['Париж', 'Paris'], 'Europe/Madrid': ['Мадрид', 'Madrid'],
  'Europe/Rome': ['Рим', 'Rome'], 'Europe/Prague': ['Прага', 'Prague'], 'Europe/Vienna': ['Вена', 'Vienna'], 'Europe/Amsterdam': ['Амстердам', 'Amsterdam'], 'Europe/London': ['Лондон', 'London'], 'Europe/Lisbon': ['Лиссабон', 'Lisbon'],
  'Europe/Belgrade': ['Белград', 'Belgrade'], 'Europe/Sofia': ['София', 'Sofia'], 'Europe/Athens': ['Афины', 'Athens'], 'Europe/Istanbul': ['Стамбул', 'Istanbul'], 'Asia/Nicosia': ['Никосия', 'Nicosia'], 'Asia/Jerusalem': ['Иерусалим', 'Jerusalem'],
  'Asia/Tbilisi': ['Тбилиси', 'Tbilisi'], 'Asia/Yerevan': ['Ереван', 'Yerevan'], 'Asia/Baku': ['Баку', 'Baku'], 'Asia/Dubai': ['Дубай', 'Dubai'], 'Asia/Almaty': ['Алматы', 'Almaty'], 'Asia/Tashkent': ['Ташкент', 'Tashkent'],
  'Asia/Bishkek': ['Бишкек', 'Bishkek'], 'Asia/Bangkok': ['Бангкок', 'Bangkok'], 'Asia/Makassar': ['Бали', 'Bali'], 'Asia/Shanghai': ['Шанхай', 'Shanghai'], 'Asia/Tokyo': ['Токио', 'Tokyo'],
  'America/New_York': ['Нью-Йорк', 'New York'], 'America/Chicago': ['Чикаго', 'Chicago'], 'America/Denver': ['Денвер', 'Denver'], 'America/Los_Angeles': ['Лос-Анджелес', 'Los Angeles'], 'America/Toronto': ['Торонто', 'Toronto'], UTC: ['UTC', 'UTC'],
}
export const city = (tz: string, lang: Lang) => CITY[tz]?.[lang === 'ru' ? 0 : 1] ?? tz.split('/').pop()!.replace(/_/g, ' ')
/** a zone without a place, such as Etc/GMT-2. Its name has the sign turned around (it is GMT+2), so it is never shown */
export const placeless = (tz: string) => /^(Etc\/|GMT|UTC|UCT|Zulu|Universal|Greenwich)/.test(tz)
/** "Москва, GMT+3"; a zone without a place is just "GMT+2" */
export const tzWords = (tz: string, lang: Lang, at = new Date()) => (placeless(tz) ? gmt(at, tz) : `${city(tz, lang)}, ${gmt(at, tz)}`)

export function allZones(): string[] {
  const known = Object.keys(CITY).filter((z) => z !== 'Europe/Kiev' && validTz(z))
  const rest = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return [...new Set([...known, ...rest.filter((z) => !placeless(z))])]
}

/** "45 минут", "1 час", "1 ч 30 мин" */
export function lengthWords(min: number, lang: Lang) {
  if (lang === 'en') return min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : min === 60 ? '1 hour' : `${min / 60} hours`
  if (min >= 60) return min % 60 ? `${Math.floor(min / 60)} ч ${min % 60} мин` : min === 60 ? '1 час' : min / 60 < 5 ? `${min / 60} часа` : `${min / 60} часов`
  const a = min % 10, b = min % 100
  return `${min} ${a === 1 && b !== 11 ? 'минута' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'минуты' : 'минут'}`
}

/** "через 12 минут", "in 3 hours", "через 2 дня" */
export function inWords(ms: number, lang: Lang) {
  const min = Math.max(1, Math.ceil(ms / 6e4)), f = new Intl.RelativeTimeFormat(loc(lang))
  return min < 60 ? f.format(min, 'minute') : min < 48 * 60 ? f.format(Math.round(min / 60), 'hour') : f.format(Math.round(min / 1440), 'day')
}
