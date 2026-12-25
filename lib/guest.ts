import 'server-only'
import { doorState, inside } from './visits'
import type { Lang } from './time'
import { EARLY_MIN, type CallRow, type CallStatus } from './types'

/** One booking as its guest sees it. Private notes, the contact fields and the log stay on the server. */
export type MyCall = {
  code: string; status: CallStatus; startsAt: number; endsAt: number; proposedAt: number | null; message: string | null
  name: string; email: string; comment: string; tz: string; lang: Lang; opensAt: number; open: boolean; people: number; live: boolean; by: 'guest' | 'host' | 'system' | null
}
export function myCall(c: CallRow, now = Date.now()): MyCall {
  return {
    code: c.code, status: c.status, startsAt: c.startsAt, endsAt: c.endsAt, proposedAt: c.proposedAt, message: c.status === 'cancelled' ? (c.cancelledBy === 'host' ? c.cancelReason : null) : c.proposedNote,
    name: c.name, email: c.email, comment: c.comment, tz: c.tz, lang: c.lang, opensAt: c.startsAt - EARLY_MIN * 6e4, open: doorState(c, now) === 'open', people: inside(c.id),
    live: ['pending', 'confirmed', 'proposed'].includes(c.status) && Math.max(c.endsAt, c.proposedAt ?? 0) > now, by: c.cancelledBy,
  }
}
