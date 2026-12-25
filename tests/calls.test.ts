import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
process.env.APP_SECRET = 'x'.repeat(40)
process.env.APP_URL = 'https://call.example.com'
process.env.MAIL_FROM = 'host@example.com' // and no SMTP server: letters stay in the queue, where the tests read them

const { useMemoryDb, all, one, run, update, insert } = await import('../lib/db')
const calls = await import('../lib/calls')
const { putSection, putDay, getSettings } = await import('../lib/settings')
const { manageKey, readManageKey, newCode, guestIdentity, seal, unseal } = await import('../lib/keys')
const { plan, finish } = await import('../lib/worker')
const { onEvent, doorState, kick, endForAll, forgotten, inside, reopened } = await import('../lib/visits')
const { ics } = await import('../lib/ics')
const { calendarEvent, saveLinks } = await import('../lib/letters')
import type { BookingInput, CallRow, ErrorCode } from '../lib/types'

const H = 36e5, M = 6e4, DAY = 864e5
const ALWAYS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((d) => [d, [['00:00', '24:00']]]))
const form = (o: Partial<BookingInput> = {}): BookingInput => ({
  reqId: crypto.randomUUID(), start: calls.free(getSettings(), 30)[0], duration: 30, name: 'Анна Петрова', email: 'anna@example.com', phone: '+7 900 123-45-67', channel: 'telegram', handle: 'anna_p',
  comment: 'Нужен сайт', tz: 'Europe/Moscow', lang: 'ru', consent: true, ...o,
})
const code = (want: ErrorCode, fn: () => unknown) => assert.throws(fn, (e: { code?: string }) => e.code === want || (console.error('got', e), false))
const mails = (id: number) => all<{ kind: string; subject: string; html: string; body: string; ics: string | null; icsMethod: string | null; recipient: string }>('SELECT * FROM mails WHERE callId = ? ORDER BY id', [id])
const kinds = (id: number) => mails(id).map((m) => m.kind)
const get = (id: number) => calls.callById(id)!

beforeEach(() => {
  useMemoryDb()
  putSection('schedule', { open: true, tz: 'Europe/Chisinau', weekly: ALWAYS, buffer: 0, notice: 0 })
  putSection('notify', { email: 'host@example.com' })
  putSection('texts', { ru: { host: 'Мария' }, en: { host: 'Maria' } })
})

test('a booking: row, two letters, an invitation', () => {
  const c = calls.book(form())
  assert.equal(c.status, 'confirmed'); assert.equal(c.phone, '+79001234567'); assert.equal(c.handle, '@anna_p')
  assert.deepEqual(kinds(c.id), ['gConfirmed', 'hNew'])
  const [g, h] = mails(c.id)
  assert.equal(g.recipient, 'anna@example.com'); assert.equal(g.icsMethod, 'REQUEST'); assert.match(g.subject, /Звонок подтверждён/)
  assert.ok(g.body.includes(`https://call.example.com/r/${c.code}`) && g.body.includes(manageKey(c.code)))
  assert.ok(!g.body.includes('Нужен сайт'), 'what the visitor typed is not mailed to the address they typed')
  assert.ok(h.body.includes('Нужен сайт') && !h.body.includes(manageKey(c.code)))
})

test('one time, one booking', () => {
  const start = calls.free(getSettings(), 30)[4]
  calls.book(form({ start }))
  code('taken', () => calls.book(form({ start, email: 'b@example.com' })))
  code('taken', () => calls.book(form({ start: start + 7 * M, email: 'b@example.com' })))
  assert.ok(!calls.free(getSettings(), 30).includes(start))
})

test('a repeated submit returns the same booking', () => {
  const f = form(), a = calls.book(f), b = calls.book(f)
  assert.equal(a.id, b.id); assert.equal(mails(a.id).length, 2)
  code('invalid', () => calls.book({ ...f, email: 'other@example.com' })) // a guessed id shows nobody else's booking
})

test('what is not accepted', () => {
  const bad: [Partial<BookingInput>, ErrorCode][] = [
    [{ name: '' }, 'name'], [{ name: 'Win at http://spam.ru' }, 'name'], [{ name: 'Бонус 5000 на казино.рф' }, 'name'], [{ name: 'www.casino' }, 'name'], [{ reqId: ['a'.repeat(20)] as unknown as string }, 'invalid'], [{ name: '12345' }, 'name'], [{ name: 'я'.repeat(81) }, 'name'],
    [{ email: 'no' }, 'email'], [{ email: 'a@b.ru\nBcc: x@y.ru' }, 'email'], [{ email: 'a b@c.ru' }, 'email'], [{ phone: '' }, 'phone'], [{ phone: '123' }, 'phone'], [{ phone: '+7 900 abc' }, 'phone'],
    [{ channel: '' }, 'channel'], [{ channel: 'max' }, 'channel'], [{ comment: ' ' }, 'comment'], [{ consent: false }, 'consent'], [{ duration: 45 }, 'time'], [{ start: 1.5 }, 'time'], [{ start: Date.now() - DAY }, 'taken'], [{ reqId: 'short' }, 'invalid'],
  ]
  for (const [o, want] of bad) code(want, () => calls.book(form(o)))
  assert.equal(one<{ n: number }>('SELECT count(*) n FROM calls')!.n, 0)
  putSection('schedule', { open: false }); code('closed', () => calls.book(form()))
})

test('nothing hidden in what is typed: no second line in a calendar, no link in a name', () => {
  const c = calls.book(form({ name: 'Анна\u2028ATTACH:x\u0085\u2066Петрова', comment: 'раз\u2028два\u0085три\u202eчетыре' }))
  assert.equal(c.name, 'Анна ATTACH:x Петрова'); assert.equal(c.comment, 'раз\nдва\nтри четыре')
  for (const m of mails(c.id)) assert.ok(!/[\u0080-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(m.ics! + m.body + m.subject))
  for (const dot of ['.', '\u3002', '\uff0e', '\uff61']) assert.equal(calls.book(form({ name: `Казино${dot}рф`, email: `a${dot.charCodeAt(0)}@example.com` })).name, 'Казино. рф')
})

test('one mailbox, however its address is written', () => {
  for (const [a, b] of [['anna+1@example.com', 'anna@example.com'], ['a.n.n.a+x@gmail.com', 'anna@gmail.com'], ['an.na@googlemail.com', 'anna@gmail.com'], ['an.na@example.com', 'an.na@example.com'], ['', '']]) assert.equal(calls.mailbox(a), b)
  for (const email of ['anna@gmail.com', 'a.nna@gmail.com', 'an.na+1@googlemail.com']) calls.book(form({ email }))
  code('many', () => calls.book(form({ email: 'ann.a@gmail.com' })))
})

test('phones', () => {
  assert.equal(calls.cleanPhone('8 (900) 123-45-67'), '+79001234567')
  assert.equal(calls.cleanPhone('0037369123456'), '+37369123456')
  assert.equal(calls.cleanPhone('+44 20 7946 0958'), '+442079460958')
  for (const x of ['', '+', 'tel', '+0 123 456 789', '1'.repeat(16)]) assert.equal(calls.cleanPhone(x), '')
})

test('optional and hidden fields', () => {
  putSection('form', { phone: 'off', channel: 'optional', comment: 'off', consent: false })
  const c = calls.book(form({ phone: '+79001234567', channel: '', comment: 'x', consent: false }))
  assert.deepEqual([c.phone, c.channel, c.comment, c.consentAt], ['', '', '', null])
})

test('a name never becomes a link in a letter', () => {
  const names = [['casino.com', 'casino. com'], ['на казино.рф', 'на казино. рф'], ['А.С.Пушкин', 'А. С. Пушкин'], ['J. Smith', 'J. Smith']]
  for (const [i, [typed, kept]] of names.entries()) {
    const c = calls.book(form({ name: typed, email: `n${i}@example.com` }))
    assert.equal(c.name, kept); assert.ok(!/[\p{L}\d]\.(?:com|рф)/u.test(mails(c.id)[0].body.replace(/https?:\S+/g, '')))
  }
})

test('the form cannot fill a stranger\'s mailbox', () => {
  const letters = () => one<{ n: number }>(`SELECT count(*) n FROM mails WHERE recipient LIKE 'victim%'`)!.n
  let stopped = 0
  for (let i = 0; i < 40; i++) try {
    const c = calls.book(form({ email: `victim+${i}@example.com` }))
    for (let k = 0; k < 9; k++) calls.guestMove(c.id, calls.free(getSettings(), 30, { except: c.id })[k + 3])
  } catch (e) { if ((e as { code?: string }).code !== 'many') throw e; stopped++; for (const c of all<CallRow>(`SELECT * FROM calls WHERE status = 'confirmed'`)) calls.cancel(c.id, 'guest', '') }
  assert.ok(stopped > 30 && letters() <= 15, `${letters()} letters`)
  calls.book(form({ email: 'other@example.com' }))
})

test('a ceiling for the whole service', () => {
  let n = 0
  putSection('schedule', { horizon: 60 })
  code('many', () => { for (; n < 150; n++) calls.book(form({ email: `p${n}@example.com` })) })
  assert.equal(n, 100)
})

test('free times are counted once and never shown stale', () => {
  const s = getSettings(), a = calls.openTimes(s, 30)
  assert.equal(calls.openTimes(s, 30), a); assert.deepEqual(a, calls.free(s, 30))
  const c = calls.book(form({ start: a[2] }))
  assert.ok(!calls.openTimes(getSettings(), 30).includes(a[2]))
  calls.cancel(c.id, 'host', ''); assert.ok(calls.openTimes(getSettings(), 30).includes(a[2]))
  putSection('schedule', { open: true, notice: 48 }); assert.ok(calls.openTimes(getSettings(), 30)[0] > Date.now() + 47 * H)
})

test('one address cannot flood the calendar', () => {
  for (let i = 0; i < 3; i++) calls.book(form())
  code('many', () => calls.book(form())); code('many', () => calls.book(form({ email: 'anna+new@example.com' })))
  calls.book(form({ email: 'other@example.com' }))
})

test('confirmation by hand', () => {
  putSection('schedule', { confirm: 'manual' })
  const c = calls.book(form())
  assert.equal(c.status, 'pending'); assert.deepEqual(kinds(c.id), ['gReceived', 'hPending']); assert.equal(doorState(c, c.startsAt), 'state')
  assert.equal(calls.confirm(c.id).status, 'confirmed')
  assert.equal(kinds(c.id).at(-1), 'gConfirmed')
  code('state', () => calls.confirm(c.id))
})

test('the host offers another time, the guest agrees', () => {
  const c = calls.book(form()), at = c.startsAt + 5 * H
  const p = calls.offer(c.id, at, 'Встреча', true)
  assert.deepEqual([p.status, p.startsAt, p.proposedAt], ['proposed', c.startsAt, at])
  const free = calls.free(getSettings(), 30)
  assert.ok(!free.includes(at) && !free.includes(c.startsAt), 'both times are held until the answer')
  assert.ok(mails(c.id).at(-1)!.body.includes('Встреча'))
  const a = calls.accept(c.id)
  assert.deepEqual([a.status, a.startsAt, a.endsAt, a.proposedAt], ['confirmed', at, at + 30 * M, null])
  assert.ok(calls.free(getSettings(), 30).includes(c.startsAt), 'the first time is free again')
  assert.deepEqual(kinds(c.id).slice(-2), ['gConfirmed', 'hAccepted'])
  code('state', () => calls.accept(c.id))
})

test('two offers in a row are two letters; an agreed move needs no answer', () => {
  const c = calls.book(form())
  calls.offer(c.id, c.startsAt + H, '', true); run('UPDATE mails SET key = key || \'-\'') // the same millisecond in a test
  calls.offer(c.id, c.startsAt + 2 * H, '', true)
  assert.equal(kinds(c.id).filter((k) => k === 'gProposed').length, 2)
  const m = calls.offer(c.id, c.startsAt + 3 * H, 'Как договорились', false)
  assert.deepEqual([m.status, m.startsAt, kinds(c.id).at(-1)], ['confirmed', c.startsAt + 3 * H, 'gMoved'])
  code('past', () => calls.offer(c.id, Date.now() - H, '', true))
})

test('the guest moves and cancels', () => {
  const c = calls.book(form()), other = calls.book(form({ email: 'b@example.com' }))
  code('taken', () => calls.guestMove(c.id, other.startsAt))
  const at = calls.free(getSettings(), 30, { except: c.id })[6]
  const m = calls.guestMove(c.id, at)
  assert.deepEqual([m.startsAt, m.seq, kinds(c.id).slice(-2)], [at, c.seq + 1, ['gMoved', 'hMoved']])
  const x = calls.cancel(c.id, 'guest', 'Планы изменились')
  assert.equal(x.status, 'cancelled'); assert.equal(mails(c.id).at(-2)!.icsMethod, 'CANCEL'); assert.ok(mails(c.id).at(-1)!.body.includes('Планы изменились'))
  assert.ok(calls.free(getSettings(), 30).includes(at))
  code('state', () => calls.cancel(c.id, 'guest', '')); code('state', () => calls.guestMove(c.id, at))
  code('notFound', () => calls.cancel(999, 'guest', ''))
})

test('a move to something that is not a time', () => {
  const c = calls.book(form())
  for (const at of [NaN, Infinity, 1.5, 9e15, -9e15]) assert.throws(() => calls.guestMove(c.id, at), (e: { code?: string }) => e.code === 'time' || e.code === 'taken')
  assert.equal(get(c.id).startsAt, c.startsAt)
})

test('reminders: once each, none right after booking', () => {
  const now = Date.now(), c = calls.book(form({ start: calls.free(getSettings(), 30, { from: now + 40 * H })[0] })), at = c.startsAt
  plan(at - 30 * H); assert.equal(kinds(c.id).length, 2)
  plan(at - 24 * H + M); plan(at - 24 * H + 2 * M)
  plan(at - H + M); plan(at - H + 2 * M)
  plan(at - 14 * M); plan(at - 13 * M)
  assert.deepEqual(kinds(c.id).slice(2), ['gDay', 'gHour', 'hSoon'])
  const soon = calls.book(form({ email: 'b@example.com', start: calls.free(getSettings(), 30)[0] }))
  plan(soon.startsAt - 20 * M); assert.deepEqual(kinds(soon.id), ['gConfirmed', 'hNew'])
})

test('no answer: a nudge, then the booking closes', () => {
  const c = calls.book(form()), at = c.startsAt + 3 * DAY
  calls.offer(c.id, at, '', true)
  plan(Date.now() + 25 * H); plan(Date.now() + 26 * H)
  assert.equal(kinds(c.id).filter((k) => k === 'gNudge').length, 1)
  plan(at + 1)
  assert.deepEqual([get(c.id).status, get(c.id).cancelledBy, kinds(c.id).slice(-2)], ['cancelled', 'system', ['gExpired', 'hExpired']])
})

test('visits: who came, and what became of the call', () => {
  const ev = (event: string, room: CallRow, sid: string, identity?: string, person?: string, at = Date.now()) =>
    onEvent({ event, createdAt: BigInt(Math.floor(at / 1000)), room: { sid, name: room.code }, participant: identity ? { sid: person, identity, name: identity } : undefined } as never)
  const c = calls.book(form()), none = calls.book(form({ email: 'b@example.com' }))
  ev('room_started', c, 'RM1'); ev('participant_joined', c, 'RM1', 'g-1', 'PA1'); ev('participant_joined', c, 'RM1', 'g-1', 'PA1')
  assert.equal(kinds(c.id).filter((k) => k === 'hWaiting').length, 1); assert.equal(get(c.id).metAt, null)
  ev('participant_joined', c, 'RM1', 'host', 'PA2'); assert.ok(get(c.id).metAt)
  finish(c.endsAt + H); assert.equal(get(c.id).status, 'confirmed', 'not over while people are talking')
  ev('room_finished', c, 'RM1'); ev('room_finished', c, 'RM1')
  assert.equal(one<{ n: number }>('SELECT count(*) n FROM people WHERE leftAt IS NULL')!.n, 0)
  finish(Math.max(c.endsAt, none.endsAt) + H)
  assert.deepEqual([get(c.id).status, get(none.id).status], ['done', 'noshow'])
  onEvent({ event: 'room_started', room: { sid: 'RMx', name: 'unknown' } } as never)
})

test('calls end by themselves', async () => {
  const T = Date.now(), room = () => calls.create({ title: 'Now', name: '', email: '', phone: '', start: null, duration: 30, lang: 'en', comment: '', tz: '' })
  const ev = (event: string, c: CallRow, identity = '', at = Date.now()) =>
    onEvent({ event, createdAt: BigInt(Math.floor(at / 1000)), room: { sid: `R${c.id}`, name: c.code }, participant: identity ? { sid: `P${c.id}${identity}`, identity, name: identity } : undefined } as never)
  const status = (...c: CallRow[]) => c.map((x) => get(x.id).status)

  // a talk between two people, neither signed in as the host; one person alone; a room nobody opened
  const talk = room(), alone = room(), empty = room()
  ev('participant_joined', talk, 'g-1', T); ev('participant_joined', talk, 'g-2', T + M); ev('participant_joined', alone, 'g-1', T)
  finish(T + 3 * H); assert.deepEqual(status(talk, alone, empty), ['confirmed', 'confirmed', 'noshow'], 'an empty room goes in an hour, a lively one stays')
  assert.deepEqual(forgotten(T + 20 * M), []); assert.deepEqual(forgotten(T + 32 * M), [alone.code], 'one person alone for half an hour')
  ev('participant_left', talk, 'g-2', T + 10 * M); assert.deepEqual(forgotten(T + 35 * M), [alone.code]); assert.deepEqual(forgotten(T + 41 * M).length, 2)
  assert.equal(forgotten(T + 13 * H).length, 2)
  ev('room_finished', talk, '', T + 20 * M); ev('room_finished', alone, '', T + 20 * M)
  finish(T + 24 * M); assert.deepEqual(status(talk, alone), ['confirmed', 'confirmed'], 'a lost connection is not the end')
  finish(T + 26 * M); assert.deepEqual(status(talk, alone), ['done', 'confirmed']); assert.ok(get(talk.id).metAt)
  finish(T + 79 * M); assert.equal(get(alone.id).status, 'confirmed'); finish(T + 81 * M); assert.equal(get(alone.id).status, 'noshow')
  assert.deepEqual([doorState(get(talk.id)), doorState(reopened(get(talk.id)))], ['over', 'open'], 'closed for guests, the host may open it again')
  assert.ok(all<{ type: string }>('SELECT type FROM log WHERE callId = ?', [talk.id]).some((l) => l.type === 'over'))

  // a booking that ended early; the guest can still come back, and a move starts the count anew
  const c = calls.book(form()), at = c.startsAt
  ev('participant_joined', c, 'host', T); ev('participant_joined', c, 'g-1', T); ev('room_finished', c, '', T + M)
  finish(at - M); assert.equal(get(c.id).status, 'confirmed', 'not before its time')
  calls.offer(c.id, at + DAY, '', false); assert.equal(get(c.id).metAt, null)
  finish(at + DAY + 20 * M); assert.equal(get(c.id).status, 'confirmed', 'an earlier talk does not count for the new time')
  finish(at + DAY + 61 * M); assert.equal(get(c.id).status, 'noshow')
  const d = calls.book(form({ email: 'd@example.com' }))
  update('calls', d.id, { startsAt: T, endsAt: T + 30 * M })
  ev('participant_joined', d, 'host', T); ev('participant_joined', d, 'g-1', T); ev('room_finished', d, '', T + 8 * M)
  finish(T + 14 * M); assert.deepEqual([get(d.id).status, doorState(get(d.id), T + 15 * M)], ['done', 'open'])
  // ended from the list, without going in
  const e = room(); ev('participant_joined', e, 'g-1', T); ev('participant_joined', e, 'g-2', T); ev('room_finished', e, '', T + M)
  await endForAll(get(e.id)); assert.deepEqual([get(e.id).status, get(e.id).ended], ['done', 1])
})

test('removed stays removed, ended stays ended', async () => {
  const ev = (c: CallRow, identity: string, person: string, sid = 'RM1') => onEvent({ event: 'participant_joined', createdAt: BigInt(Math.floor(Date.now() / 1000)), room: { sid, name: c.code }, participant: { sid: person, identity, name: identity } } as never)
  const inside = (id: number) => all<{ sid: string }>('SELECT p.sid FROM people p JOIN visits v ON v.id = p.visitId WHERE v.callId = ? ORDER BY p.id', [id]).map((p) => p.sid)
  const c = calls.book(form())
  ev(c, 'host', 'P0'); ev(c, 'g-bad', 'P1'); ev(c, 'g-good', 'P2')
  await kick(get(c.id), 'g-bad')
  assert.equal(get(c.id).locked, 1)
  ev(c, 'g-bad', 'P3'); ev(c, 'g-other-tab', 'P4'); ev(c, 'g-good', 'P5')
  assert.deepEqual(inside(c.id), ['P0', 'P1', 'P2', 'P5'], 'a pass taken earlier does not help')
  await endForAll(get(c.id))
  assert.deepEqual([get(c.id).status, get(c.id).ended, doorState(get(c.id), c.startsAt)], ['done', 1, 'over'])
  // the host only looked in before the guest came: the guest can still enter
  const d = calls.book(form({ email: 'd@example.com' })); ev(d, 'host', 'Q1', 'RM2'); await endForAll(get(d.id))
  assert.equal(doorState(get(d.id), d.startsAt), 'open')
})

test('how many are inside: people, not their tabs, and only those who are there', () => {
  const c = calls.create({ title: 'Now', name: '', email: '', phone: '', start: null, duration: 30, lang: 'en', comment: '', tz: '' })
  const ev = (event: string, person: string, identity: string) => onEvent({ event, createdAt: BigInt(Math.floor(Date.now() / 1000)), room: { sid: `R${c.id}`, name: c.code }, participant: { sid: person, identity, name: identity } } as never)
  assert.equal(inside(c.id), 0)
  ev('participant_joined', 'P1', 'host'); ev('participant_joined', 'P2', 'g-anna0000000'); ev('participant_joined', 'P3', 'g-anna0000000')
  assert.equal(inside(c.id), 2)
  ev('participant_left', 'P2', 'g-anna0000000'); assert.equal(inside(c.id), 2)
  ev('participant_left', 'P3', 'g-anna0000000'); assert.equal(inside(c.id), 1)
})

test('one letter an hour that a guest is waiting', () => {
  const c = calls.book(form())
  for (let i = 0; i < 5; i++) onEvent({ event: 'participant_joined', room: { sid: `RM${i}`, name: c.code }, participant: { sid: `P${i}`, identity: 'g-1', name: 'x' } } as never)
  assert.ok(kinds(c.id).filter((k) => k === 'hWaiting').length <= 2)
})

test('the door', () => {
  const c = calls.book(form()), s = c.startsAt
  assert.deepEqual([doorState(c, s - H), doorState(c, s - 14 * M), doorState(c, c.endsAt + H), doorState(c, c.endsAt + 3 * H)], ['early', 'open', 'open', 'over'])
  const i = calls.create({ title: 'Срочно', name: '', email: '', phone: '', start: null, duration: 30, lang: 'ru', comment: '', tz: '' })
  assert.deepEqual([i.kind, doorState(i), doorState(i, Date.now() + 13 * H), mails(i.id).length], ['instant', 'open', 'over', 0])
  assert.ok(calls.free(getSettings(), 30).length > 0)
})

test('keys', () => {
  const a = newCode(), k = manageKey(a)
  assert.match(a, /^[a-z0-9]{14}$/); assert.equal(readManageKey(k), a)
  for (const bad of [a, `${a}.`, `${newCode()}.${k.split('.')[1]}`, k.slice(0, -1), k + 'x', `${k}.x`, null, {}, '../..']) assert.equal(readManageKey(bad), null)
  assert.notEqual(guestIdentity(a, 'one'), guestIdentity(a, 'two'))
  const sealed = seal('пароль', 'smtp.a:465:me')
  assert.equal(unseal(sealed, 'smtp.a:465:me'), 'пароль'); assert.equal(unseal(sealed, 'smtp.evil:465:me'), null)
})

test('ways to get in touch: the ready ones and the owner\'s own', () => {
  const s = putSection('form', { phone: 'off', channels: ['Signal', 'email', ' signal ', 'WhatsApp', 'Почта', '<b>', '***', 'whatsapp', 'telegram', 'WeChat'] })
  assert.deepEqual(s.channels, ['telegram', 'whatsapp', 'email', 'Signal', 'b', 'WeChat'])
  const go = (o: Partial<BookingInput>) => calls.book(form({ email: `${crypto.randomUUID()}@example.com`, phone: '', handle: '', start: calls.free(getSettings(), 30)[0], ...o }))
  code('handle', () => go({ channel: 'Signal' })); code('handle', () => go({ channel: 'telegram' })); code('channel', () => go({ channel: 'Viber' }))
  code('phone', () => go({ channel: 'whatsapp' })) // the number is not asked for in general, but this way is a number
  const w = go({ channel: 'whatsapp', phone: '+44 20 7946 0958' }), c = go({ channel: 'Signal', handle: 'anna.01' })
  assert.deepEqual([w.phone, c.phone, c.channel, c.handle], ['+442079460958', '', 'Signal', 'anna.01'])
  assert.ok(mails(c.id).find((m) => m.kind === 'hNew')!.body.includes('Signal, anna.01'))
  // a number typed where a name is asked is kept as a number
  const n = go({ channel: 'telegram', handle: '8 900 123-45-67' }), q = go({ channel: 'Signal', handle: '+44 20 7946 0958' }), id = go({ channel: 'WeChat', handle: '79001234567' })
  assert.deepEqual([n.phone, n.handle, q.phone, q.handle, id.phone, id.handle], ['+79001234567', '', '+442079460958', '', '', '79001234567'])
  putSection('form', { phone: 'optional' }); code('handle', () => go({ channel: 'Signal' }))
})

test('those who chose email are not asked for a number', () => {
  putSection('form', { phone: 'required', channel: 'required', channels: ['telegram', 'whatsapp', 'email'] })
  const go = (o: Partial<BookingInput>) => calls.book(form({ email: `${crypto.randomUUID()}@example.com`, phone: '', handle: '', start: calls.free(getSettings(), 30)[0], ...o }))
  const c = go({ channel: 'email' })
  assert.deepEqual([c.phone, c.channel, c.handle], ['', 'email', ''])
  assert.equal(go({ channel: 'email', phone: '+79001234567' }).phone, '') // what the form does not ask for is not kept
  code('phone', () => go({ channel: 'telegram', handle: 'anna_p' })); code('phone', () => go({ channel: 'whatsapp' }))
})

test('settings keep their old value when a field is broken', () => {
  const s = putSection('brand', { name: 'Студия', accent: 'red;}', logo: '../../etc/passwd', site: 'javascript:alert(1)', langs: ['xx'] })
  assert.deepEqual([s.name, s.accent, s.logo, s.site, s.langs], ['Студия', '#4268ba', '', '', ['en', 'ru']])
  assert.deepEqual(putSection('widget', { sites: ['example.com/page', 'https://a.ru', 'x y', "https://b.ru; script-src *"] }).sites, ['https://example.com', 'https://a.ru'])
  putDay('2026-13-45', []); assert.equal(one<{ n: number }>('SELECT count(*) n FROM days')!.n, 0)
})

test('calendar file: long and special lines', () => {
  const t = ics({ method: 'REQUEST', uid: 'u', seq: 2, start: 0, end: 18e5, stamp: 0, title: 'Звонок; с, запятой ' + 'ы'.repeat(80), text: 'a\nb', url: 'https://x.y/r/1', organizer: { name: 'A "B"', email: 'a@b.c' } })
  assert.ok(t.split('\r\n').every((l) => Buffer.byteLength(l) <= 75)); assert.ok(t.includes('DESCRIPTION:a\\nb') && t.includes('Звонок\\; с\\, запятой') && t.includes('SEQUENCE:2'))
})

test('topics of the quiz: tidied, unique, no more than eight', () => {
  const t = putSection('texts', { ru: { topics: [' Сайт ', 'сайт', '', 'Реклама', 'я'.repeat(60), ...Array.from({ length: 12 }, (_, i) => `Тема ${i}`)] } })
  assert.equal(t.ru.topics.length, 8); assert.deepEqual(t.ru.topics.slice(0, 2), ['Сайт', 'Реклама']); assert.ok(t.ru.topics.every((x) => x.length > 0 && x.length <= 40))
  assert.deepEqual(putSection('texts', { ru: { topics: 'not a list' } }).ru.topics, t.ru.topics)
})

test('the call in a calendar: tentative until it is confirmed, the same event afterwards', () => {
  putSection('schedule', { confirm: 'manual' })
  const c = calls.book(form()), s = getSettings(), before = ics(calendarEvent(s, c, 'PUBLISH', 0)), l = saveLinks(s, c)
  assert.ok(before.includes('STATUS:TENTATIVE') && before.includes('ждёт'))
  assert.ok(!before.includes('/r/') && !l.google.includes(encodeURIComponent('/r/')), 'the room is not given away before the host agrees')
  assert.ok(l.page.startsWith('https://call.example.com/b/') && l.file.startsWith('/api/calendar/') && l.google.startsWith('https://calendar.google.com/'))
  calls.confirm(c.id)
  const after = ics(calendarEvent(s, get(c.id), 'PUBLISH', 0)), uid = (x: string) => /UID:(.+)/.exec(x)![1]
  assert.ok(after.includes('STATUS:CONFIRMED') && !after.includes('ждёт')); assert.equal(uid(before), uid(after))
})

test('deleting a call deletes everything about the person', () => {
  const c = calls.book(form()); calls.remove(c.id)
  for (const t of ['calls', 'log', 'mails', 'visits', 'people']) assert.equal(one<{ n: number }>(`SELECT count(*) n FROM ${t}`)!.n, 0)
  void insert; void update
})
