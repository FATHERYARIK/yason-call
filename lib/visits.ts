import 'server-only'
import type { WebhookEvent } from 'livekit-server-sdk'
import { callByCode, callById, note, remove } from './calls'
import { all, insert, one, run, tx, update } from './db'
import { HOST_IDENTITY, guestIdentity } from './keys'
import { toHost } from './letters'
import { inRoom, joinToken, livekitReady, openRoom, rooms } from './livekit'
import { getSettings } from './settings'
import { kickMail } from './smtp'
import { ALONE_MIN, EARLY_MIN, INSTANT_HOURS, LATE_MIN, type CallRow, type ErrorCode } from './types'

export type VisitRow = { id: number; callId: number; sid: string; startedAt: number; endedAt: number | null }
export type PersonRow = { id: number; visitId: number; identity: string; name: string; host: number; kicked: number; joinedAt: number; leftAt: number | null }

/** Whether the room lets a guest in now. The host may come at any time while the call is not cancelled. */
export function doorState(c: CallRow, now = Date.now()): 'open' | ErrorCode {
  if (c.status === 'cancelled' || c.ended) return 'over'
  if (c.kind === 'instant') return c.status === 'confirmed' && now < c.startsAt + INSTANT_HOURS * 36e5 ? 'open' : 'over'
  if (c.status === 'pending' || c.status === 'proposed') return 'state'
  if (now < c.startsAt - EARLY_MIN * 6e4) return 'early'
  return now > c.endsAt + LATE_MIN * 6e4 ? 'over' : 'open'
}

/** For the host a call that is over opens again while its time is not up: the link they have sent keeps working. */
export const reopened = (c: CallRow): CallRow => (c.status === 'cancelled' ? c : { ...c, ended: 0, ...(c.kind === 'instant' ? { status: 'confirmed' as const } : {}) })

export async function enter(c: CallRow, o: { host: boolean; device: string; name: string }): Promise<{ token: string } | { error: ErrorCode }> {
  if (!livekitReady()) return { error: 'video' }
  // the host ended the call and comes back in time: it is open again
  if (o.host && doorState(c) === 'over' && doorState(reopened(c)) === 'open') {
    c = { ...reopened(c), agreedAt: Date.now() } // from now on: the room is not closed again before the host is in it
    update('calls', c.id, { ended: 0, status: c.status, agreedAt: c.agreedAt })
  }
  const door = doorState(c), s = getSettings()
  if (door !== 'open' && !(o.host && (door === 'early' || door === 'state'))) return { error: door }
  const identity = o.host ? HOST_IDENTITY : guestIdentity(c.code, o.device)
  if (!o.host) {
    const before = one<{ kicked: number }>('SELECT max(p.kicked) kicked FROM people p JOIN visits v ON v.id = p.visitId WHERE v.callId = ? AND p.identity = ? HAVING count(*) > 0', [c.id, identity])
    if (before?.kicked) return { error: 'removed' }
    if (c.locked && !before) return { error: 'locked' } // someone who was inside may come back after a reload
  }
  try {
    await openRoom(c.code, s.room.maxPeople)
    if (!o.host) {
      const guests = (await inRoom(c.code)).filter((p) => p.identity !== HOST_IDENTITY && p.identity !== identity)
      if (guests.length >= s.room.maxPeople - 1) return { error: 'full' } // one place is always kept for the host
    }
    return { token: await joinToken({ code: c.code, identity, name: o.name, host: o.host }) }
  } catch (e) {
    console.error('[livekit]', e instanceof Error ? e.message : e)
    return { error: 'video' }
  }
}

/** The host ends the call for everyone. */
export async function endForAll(c: CallRow) {
  await rooms().deleteRoom(c.code).catch(() => null)
  tx(() => {
    const now = callById(c.id)!
    const metAt = now.metAt ?? (now.kind === 'instant' ? together(c.id) : null)
    // a room the host only looked into before the guest came stays open for the guest
    if (metAt) update('calls', c.id, { ended: 1, metAt, ...(now.status === 'confirmed' ? { status: 'done' } : {}) })
    else if (now.status === 'confirmed' && now.kind === 'instant') update('calls', c.id, { status: 'noshow' })
    note(c.id, 'host', 'ended')
  })
}
/** A deleted call takes its room along: without its row nothing would ever close the room, and nobody could be shown out of it. */
export async function erase(c: CallRow) {
  remove(c.id)
  if (livekitReady()) await rooms().deleteRoom(c.code).catch(() => null)
}
/** Removed means the room is closed to newcomers too: otherwise the same person comes back from another tab. */
export async function kick(c: CallRow, identity: string) {
  update('calls', c.id, { locked: 1 })
  run('UPDATE people SET kicked = 1 WHERE identity = ? AND host = 0 AND visitId IN (SELECT id FROM visits WHERE callId = ?)', [identity, c.id])
  await rooms().removeParticipant(c.code, identity).catch(() => null)
}

const ms = (v: bigint | undefined, now: number) => { const t = Number(v ?? 0) * 1000; return t > 0 && Math.abs(now - t) < 864e5 ? t : now }
function visitOf(c: CallRow, sid: string, at: number) {
  run('INSERT INTO visits (callId, sid, startedAt) VALUES (?, ?, ?) ON CONFLICT (sid) DO NOTHING', [c.id, sid, at])
  return one<VisitRow>('SELECT * FROM visits WHERE sid = ?', [sid])!
}
/** What LiveKit tells: the history of who came, when and for how long. Events may repeat or come out of order. */
export function onEvent(e: WebhookEvent) {
  const room = e.room, c = room && callByCode(room.name)
  if (!room?.sid || !c) return
  const now = Date.now(), at = ms(e.createdAt, now), p = e.participant
  let wake = false, out = ''
  tx(() => {
    if (e.event === 'room_started') visitOf(c, room.sid, at)
    else if (e.event === 'participant_joined' && p) {
      const host = p.identity === HOST_IDENTITY
      // a pass taken before the removal or before the room was closed still opens the video server's door: shown out from here
      const was = one<{ n: number; kicked: number | null }>('SELECT count(*) n, max(p.kicked) kicked FROM people p JOIN visits v ON v.id = p.visitId WHERE v.callId = ? AND p.identity = ?', [c.id, p.identity])!
      if (!host && (was.kicked || (c.locked && !was.n))) { out = p.identity; return }
      const v = visitOf(c, room.sid, at)
      run('INSERT INTO people (visitId, sid, identity, name, host, joinedAt) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (sid) DO NOTHING', [v.id, p.sid, p.identity, p.name.slice(0, 120), host ? 1 : 0, at])
      if (v.endedAt) update('visits', v.id, { endedAt: null })
      const inside = all<PersonRow>('SELECT * FROM people WHERE visitId = ? AND leftAt IS NULL', [v.id])
      const hostHere = inside.some((x) => x.host), guestHere = inside.some((x) => !x.host)
      if (hostHere && guestHere && !c.metAt) update('calls', c.id, { metAt: at })
      if (!host && !hostHere) { toHost(getSettings(), { ...c, name: c.name || p.name }, 'hWaiting', { now, key: `${c.id}:${Math.floor(now / 36e5)}`, expiresAt: now + 15 * 6e4 }); wake = true }
    } else if ((e.event === 'participant_left' || e.event === 'participant_connection_aborted') && p) run('UPDATE people SET leftAt = ? WHERE sid = ? AND leftAt IS NULL', [at, p.sid])
    else if (e.event === 'room_finished') close(room.sid, at)
  })
  if (out && livekitReady()) void rooms().removeParticipant(c.code, out).catch(() => null)
  if (wake) kickMail()
}
function close(sid: string, at: number) {
  run('UPDATE people SET leftAt = ? WHERE leftAt IS NULL AND visitId = (SELECT id FROM visits WHERE sid = ?)', [at, sid])
  run('UPDATE visits SET endedAt = ? WHERE sid = ? AND endedAt IS NULL', [at, sid])
}
/** A lost event (a restart) must not leave a call "going on" for ever: what LiveKit no longer has is closed. */
export async function reconcile() {
  const open = all<VisitRow>('SELECT * FROM visits WHERE endedAt IS NULL AND startedAt < ?', [Date.now() - 12e4])
  if (!open.length || !livekitReady()) return
  const have = new Set((await rooms().listRooms()).map((r) => r.sid))
  for (const v of open) if (!have.has(v.sid)) tx(() => close(v.sid, one<{ t: number }>('SELECT max(coalesce(leftAt, joinedAt)) t FROM people WHERE visitId = ?', [v.id])?.t || Date.now()))
}
/** When two people were first in an instant room at once, whoever they are: the host may have come without signing in. */
export const together = (callId: number) => one<{ t: number | null }>(`SELECT min(max(a.joinedAt, b.joinedAt)) t FROM people a JOIN people b ON b.visitId = a.visitId AND b.id > a.id AND b.identity != a.identity
  WHERE a.visitId IN (SELECT id FROM visits WHERE callId = ?) AND a.joinedAt < coalesce(b.leftAt, 9e15) AND b.joinedAt < coalesce(a.leftAt, 9e15)`, [callId])!.t
/** Open tabs do not keep a call going for ever: whoever has long been alone is let go, and so is everybody after twelve hours. Before the end of a booking nobody is hurried. */
export const forgotten = (now: number) => all<{ code: string }>(`SELECT c.code FROM visits v JOIN calls c ON c.id = v.callId JOIN people p ON p.visitId = v.id
  WHERE v.endedAt IS NULL AND (c.kind = 'instant' OR c.endsAt < ?1) GROUP BY v.id
  HAVING (count(DISTINCT CASE WHEN p.leftAt IS NULL THEN p.identity END) = 1 AND max(coalesce(p.leftAt, p.joinedAt)) < ?1 - ?2) OR v.startedAt < ?1 - ?3`, [now, ALONE_MIN * 6e4, INSTANT_HOURS * 36e5]).map((r) => r.code)
export async function leaveEmpty(now: number) {
  if (livekitReady()) for (const code of forgotten(now)) await rooms().deleteRoom(code)
}
/** how many people are in this room now */
export const inside = (callId: number) => one<{ n: number }>('SELECT count(DISTINCT p.identity) n FROM visits v JOIN people p ON p.visitId = v.id WHERE v.callId = ? AND v.endedAt IS NULL AND p.leftAt IS NULL', [callId])!.n
/** rooms with people in them now */
export const liveNow = () => all<{ callId: number; hosts: number; guests: number; since: number }>('SELECT v.callId, sum(p.host) hosts, sum(1 - p.host) guests, min(p.joinedAt) since FROM visits v JOIN people p ON p.visitId = v.id WHERE v.endedAt IS NULL AND p.leftAt IS NULL GROUP BY v.callId')
