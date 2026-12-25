import 'server-only'
import { callById, note } from './calls'
import { all, backup, tx, update } from './db'
import { toGuest, toHost } from './letters'
import { getSettings } from './settings'
import { sendDue } from './smtp'
import { EMPTY_MIN, NOBODY_MIN, type CallRow } from './types'
import { leaveEmpty, reconcile, together } from './visits'

const H = 36e5, M = 6e4
const g = globalThis as unknown as { __ticking?: boolean; __slow?: number }

/** Every half a minute: reminders, answers that never came, calls that are over, letters, a daily copy of the database. */
export async function tick(now = Date.now()) {
  if (g.__ticking) return
  g.__ticking = true
  try {
    plan(now)
    finish(now)
    await sendDue()
    if (now - (g.__slow ?? 0) > 5 * M) {
      g.__slow = now
      await reconcile().catch((e) => console.error('[livekit]', e instanceof Error ? e.message : e))
      await leaveEmpty(now).catch((e) => console.error('[livekit]', e instanceof Error ? e.message : e))
      backup(new Date(now).toISOString().slice(0, 10))
    }
  } finally { g.__ticking = false }
}

export function plan(now: number) {
  const s = getSettings()
  tx(() => {
    for (const c of all<CallRow>(`SELECT * FROM calls WHERE kind = 'booking' AND status = 'confirmed' AND startsAt > ? AND startsAt <= ?`, [now, now + 24 * H])) {
      const left = c.startsAt - now, key = String(c.startsAt)
      // a reminder right after the time was agreed would only be noise
      if (s.notify.guestDay && left > 20 * H && c.agreedAt < c.startsAt - 26 * H) toGuest(s, c, 'gDay', { now, key, expiresAt: c.startsAt - 6 * H })
      if (s.notify.guestHour && left <= H && left > 5 * M && c.agreedAt < c.startsAt - 1.5 * H) toGuest(s, c, 'gHour', { now, key, expiresAt: c.startsAt - 2 * M })
      if (s.notify.hostMinutes && left <= s.notify.hostMinutes * M && c.agreedAt < c.startsAt - s.notify.hostMinutes * M) toHost(s, c, 'hSoon', { now, key, expiresAt: c.startsAt + 5 * M })
    }
    for (const c of all<CallRow & { asked: number }>(`SELECT c.*, (SELECT max(at) FROM log WHERE callId = c.id AND type = 'proposed') asked FROM calls c WHERE c.status = 'proposed' AND c.proposedAt > ?`, [now + 3 * H]))
      if (now - c.asked > 24 * H) toGuest(s, c, 'gNudge', { now, key: String(c.proposedAt), expiresAt: c.proposedAt! })
    // nobody agreed in time
    for (const { id } of all<{ id: number }>(`SELECT id FROM calls WHERE (status = 'proposed' AND proposedAt <= ?) OR (status = 'pending' AND startsAt <= ?)`, [now, now])) {
      update('calls', id, { status: 'cancelled', cancelledBy: 'system', proposedAt: null, seen: 0 })
      note(id, 'system', 'expired', undefined, now)
      const c = callById(id)!
      toGuest(s, c, 'gExpired', { now }); toHost(s, c, 'hExpired', { now })
    }
  })
}

/**
 * Calls end by themselves once nobody is in the room: soon after a talk; an instant room where no talk has begun, in
 * an hour; a booking nobody came to, half an hour after its end. The room of a booking still lets its guest back in.
 */
export function finish(now: number) {
  tx(() => {
    for (const c of all<CallRow & { emptyAt: number | null }>(`SELECT c.*, (SELECT max(endedAt) FROM visits WHERE callId = c.id) emptyAt FROM calls c
      WHERE c.status = 'confirmed' AND c.startsAt <= ? AND NOT EXISTS (SELECT 1 FROM visits WHERE callId = c.id AND endedAt IS NULL)`, [now])) {
      const instant = c.kind === 'instant', metAt = c.metAt ?? (instant ? together(c.id) : null), idle = now - Math.max(c.agreedAt, c.emptyAt ?? 0)
      if (metAt ? idle < EMPTY_MIN * M : instant ? idle < NOBODY_MIN * M : c.endsAt >= now - 30 * M) continue
      update('calls', c.id, { status: metAt ? 'done' : 'noshow', metAt })
      note(c.id, 'system', metAt ? 'over' : 'empty', undefined, now)
    }
  })
}
