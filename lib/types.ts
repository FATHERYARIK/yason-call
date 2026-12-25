import type { Lang } from '@/locales/langs'
import type { Weekly, Window } from './slots'

/** Shared by the server and the browser: nothing secret, no server imports. */
export { LANGS } from '@/locales/langs'
export type ThemeChoice = 'auto' | 'light' | 'dark'
export type Need = 'required' | 'optional' | 'off'
export const CHANNELS = ['telegram', 'whatsapp', 'max', 'phone', 'email'] as const
export type KnownChannel = (typeof CHANNELS)[number]
/** one of the above, or the name of a way the owner has added: Signal, WeChat… */
export type Channel = string
export const channelName = (c: Channel, words: Record<KnownChannel, string>) => (Object.hasOwn(words, c) ? words[c as KnownChannel] : c)
/** ways that are a phone number, and ways where a person has a name of their own */
export const byNumber = (c: Channel | '') => c === 'whatsapp' || c === 'max' || c === 'phone'
export const byName = (c: Channel | '') => !!c && c !== 'email' && !byNumber(c)
/** The number is asked for when the way goes by number, or always if the owner wants it. Never from those who chose email. */
export const phoneNeeded = (need: Need, c: Channel | '') => byNumber(c) || (need === 'required' && c !== 'email')

export type Settings = {
  brand: {
    name: string
    accent: string
    theme: ThemeChoice
    /** languages the public pages come in; the first is the default and the admin's own */
    langs: Lang[]
    /** the site the logo leads to */
    site: string
    /** files in data/files; logoDark is for the dark theme and may be empty */
    logo: string; logoDark: string; photo: string
    /** the tab's icon and the picture of a link in messengers; empty: made from the colour and the logo */
    icon: string; share: string
    /** how times are written, and the first day of a week: 1 Monday, 7 Sunday */
    clock: '24' | '12'; week: 1 | 7
  }
  /** topics: what a guest can tick instead of typing; may be empty. privacy: the owner's own page about personal data; empty: the built-in one */
  texts: Record<Lang, { host: string; role: string; title: string; intro: string; topics: string[]; privacy: string }>
  schedule: {
    /** the page takes bookings */
    open: boolean
    tz: string; weekly: Weekly
    durations: number[]
    step: number; buffer: number; notice: number; horizon: number; perDay: number
    confirm: 'auto' | 'manual'
  }
  form: { phone: Need; channel: Need; comment: Need; channels: Channel[]; consent: boolean; privacyUrl: string }
  notify: { email: string; guestDay: boolean; guestHour: boolean; hostMinutes: number }
  room: { maxPeople: number }
  /** sites that may show the widget; empty = any */
  widget: { sites: string[] }
  smtp: { host: string; port: number; secure: boolean; user: string; pass: string; from: string }
}
export type Section = keyof Settings

export type CallStatus = 'pending' | 'confirmed' | 'proposed' | 'cancelled' | 'done' | 'noshow'
export type CallRow = {
  id: number; code: string; reqId: string | null; kind: 'booking' | 'instant'; status: CallStatus
  startsAt: number; endsAt: number; proposedAt: number | null; proposedNote: string | null
  title: string | null; name: string; email: string; box: string; phone: string; channel: Channel | ''; handle: string; comment: string
  lang: Lang; tz: string; note: string; cancelledBy: 'guest' | 'host' | 'system' | null; cancelReason: string | null
  seq: number; agreedAt: number; metAt: number | null; locked: number; ended: number; seen: number; consentAt: number | null; createdAt: number
}
export type LogRow = { id: number; callId: number; at: number; actor: 'guest' | 'host' | 'system'; type: string; data: string | null }
/** what a guest keeps of a booking: its page, and two ways into a calendar */
export type SaveLinks = { page: string; google: string; file: string }
export type DayRow = { date: string; windows: Window[] }

export const LIMITS = { name: 80, email: 254, phone: 32, handle: 80, comment: 2000, reason: 600, title: 120, privacy: 12_000, channel: 24, ownChannels: 6 }

export type BookingInput = {
  reqId: string; start: number; duration: number; name: string; email: string; phone: string; channel: string; handle: string
  comment: string; tz: string; lang: Lang; consent: boolean
  /** a field people never see: only a form-filling robot fills it */
  website?: string
}
/** errors a page can explain: the words are in locales/, errors.<code> */
export type ErrorCode =
  | 'taken' | 'closed' | 'invalid' | 'name' | 'email' | 'phone' | 'handle' | 'channel' | 'comment' | 'consent' | 'time' | 'many' | 'notFound' | 'state' | 'early' | 'over'
  | 'locked' | 'removed' | 'full' | 'video' | 'server' | 'auth' | 'login' | 'setup' | 'password' | 'easy' | 'file' | 'smtp' | 'past' | 'overlap' | 'offline'
export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: ErrorCode; detail?: string }

export const EARLY_MIN = 15       // guests are let into the room this long before the start
export const LATE_MIN = 120       // and this long after the end
export const INSTANT_HOURS = 12   // no newcomers in an instant room after this long, however lively it is
// calls end by themselves, see finish() in lib/worker.ts and leaveEmpty() in lib/visits.ts
export const EMPTY_MIN = 5        // everybody has left after a talk: the call is over
export const NOBODY_MIN = 60      // an instant room where no talk has begun is closed
export const ALONE_MIN = 30       // one person left alone, most likely a forgotten tab, is let go
