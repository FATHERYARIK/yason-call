// npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanWindows, freeSlots, type SlotRules, type Window } from '../lib/slots'
import { addDays, allZones, dayWords, gmt, isDate, lengthWords, offsetMin, tzWords, validTz, weekday, zoned } from '../lib/time'

const rules: SlotRules = { tz: 'Europe/Chisinau', weekly: { 1: [['10:00', '12:00']], 4: [['10:00', '13:00']] }, step: 30, buffer: 0, notice: 0, horizon: 30, perDay: 0 }
const at = (s: string) => Date.parse(s)
const iso = (l: number[]) => l.map((t) => new Date(t).toISOString())
const slots = (o: Partial<Parameters<typeof freeSlots>[0]> & { r?: Partial<SlotRules> } = {}) =>
  freeSlots({ days: new Map(), busy: [], duration: 30, now: at('2026-12-24T06:00:00Z'), to: at('2026-12-25T00:00:00Z'), ...o, rules: { ...rules, ...o.r } })

test('a zone and its clock changes', () => {
  assert.equal(offsetMin(new Date('2026-01-01T00:00:00Z'), 'Europe/Chisinau'), 120)
  assert.equal(offsetMin(new Date('2026-07-01T00:00:00Z'), 'Europe/Chisinau'), 180)
  assert.equal(offsetMin(new Date('2026-07-01T00:00:00Z'), 'Asia/Kolkata'), 330)
  assert.equal(offsetMin(new Date('2026-07-01T00:00:00Z'), 'America/New_York'), -240)
  assert.equal(zoned('2026-12-24', 600, 'Europe/Chisinau')!.toISOString(), '2026-12-24T08:00:00.000Z')
  assert.equal(zoned('2026-12-24', 1440, 'Europe/Moscow')!.toISOString(), '2026-12-24T21:00:00.000Z')
  // New York: 2026-03-08 02:30 does not exist, 2026-11-01 01:30 comes twice (the first one is meant)
  assert.equal(zoned('2026-03-08', 150, 'America/New_York'), null)
  assert.equal(zoned('2026-11-01', 90, 'America/New_York')!.toISOString(), '2026-11-01T05:30:00.000Z')
  assert.equal(zoned('2026-12-24', 0, 'Pacific/Kiritimati')!.toISOString(), '2026-12-23T10:00:00.000Z')
  assert.equal(zoned('2026-12-24', 0, 'Pacific/Pago_Pago')!.toISOString(), '2026-12-24T11:00:00.000Z')
  assert.ok(validTz('Europe/Moscow') && !validTz('Mars/Base') && !validTz('') && !validTz(5))
})

test('a zone without a place says only the offset', () => {
  assert.equal(tzWords('Etc/GMT-2', 'ru', new Date('2026-12-24T12:00:00Z')), 'GMT+2'); assert.equal(tzWords('UTC', 'en', new Date('2026-12-24T12:00:00Z')), 'GMT+0')
  assert.equal(tzWords('Europe/Chisinau', 'ru', new Date('2026-12-24T12:00:00Z')), 'Кишинёв, GMT+2'); assert.ok(!allZones().some((z) => /^(Etc\/|GMT)/.test(z)))
})

test('dates', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(weekday('2026-12-24'), 4)
  assert.equal(weekday('2026-12-27'), 7)
  assert.ok(isDate('2028-02-29') && !isDate('2026-02-29') && !isDate('2026-2-9'))
  assert.equal(gmt(new Date('2026-07-01T00:00:00Z'), 'Asia/Kolkata'), 'GMT+5:30')
  assert.equal(dayWords(new Date('2026-12-25T10:00:00Z'), 'Europe/Moscow', 'ru', new Date('2026-12-24')), 'пятница, 25 декабря')
  assert.deepEqual([21, 22, 25, 60, 90].map((n) => lengthWords(n, 'ru')), ['21 минута', '22 минуты', '25 минут', '1 час', '1 ч 30 мин'])
})

test('windows are checked, sorted and joined', () => {
  assert.deepEqual(cleanWindows([['14:00', '18:00'], ['10:00', '13:00'], ['12:30', '14:00']]), [['10:00', '18:00']])
  assert.deepEqual(cleanWindows([['20:00', '24:00']]), [['20:00', '24:00']])
  for (const bad of [[['10:00', '10:00']], [['18:00', '10:00']], [['24:00', '24:00']], [['1:00', '2:00']], [['10:00']], 'x', [[1, 2]], [['10:60', '11:00']]]) assert.equal(cleanWindows(bad), null)
})

test('free times of an ordinary day', () => {
  assert.deepEqual(iso(slots()), ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'].map((t) => `2026-12-24T${t}:00.000Z`))
  assert.equal(slots({ duration: 60 }).length, 5)
  assert.equal(slots({ duration: 240 }).length, 0)
})

test('busy times with a buffer', () => {
  const busy = [{ start: at('2026-12-24T09:00:00Z'), end: at('2026-12-24T09:30:00Z') }]
  assert.deepEqual(iso(slots({ busy })).map((s) => s.slice(11, 16)), ['08:00', '08:30', '09:30', '10:00', '10:30'])
  assert.deepEqual(iso(slots({ busy, r: { buffer: 15 } })).map((s) => s.slice(11, 16)), ['08:00', '10:00', '10:30'])
})

test('notice, horizon, day limit, a date of its own', () => {
  assert.deepEqual(iso(slots({ r: { notice: 3.5 } })).map((s) => s.slice(11, 16)), ['09:30', '10:00', '10:30'])
  const wide = (r: Partial<SlotRules>, extra = {}) => iso(slots({ to: undefined, r, ...extra })).map((s) => s.slice(0, 10))
  assert.deepEqual([...new Set(wide({ horizon: 7 }))], ['2026-12-24', '2026-12-28', '2026-12-31'])
  assert.deepEqual([...new Set(wide({ horizon: 6 }))], ['2026-12-24', '2026-12-28'])
  const busy = [{ start: at('2026-12-24T08:00:00Z'), end: at('2026-12-24T08:30:00Z') }]
  assert.deepEqual([...new Set(wide({ horizon: 6, perDay: 1 }, { busy }))], ['2026-12-28'])
  const days = new Map<string, Window[]>([['2026-12-24', []], ['2026-12-26', [['09:00', '10:00']]]])
  assert.deepEqual([...new Set(wide({ horizon: 3 }, { days }))], ['2026-12-26'])
})

test('clock changes inside a window', () => {
  const ny = { tz: 'America/New_York', weekly: { 7: [['01:00', '04:00']] as Window[] }, horizon: 3, notice: 0 }
  // 2026-03-08: 02:00 to 03:00 is skipped
  assert.deepEqual(iso(slots({ now: at('2026-03-07T12:00:00Z'), to: undefined, r: ny })), ['06:00', '06:30', '07:00', '07:30'].map((t) => `2026-03-08T${t}:00.000Z`))
  // 2026-11-01: 01:00 to 02:00 comes twice; nothing is offered twice and no two starts overlap
  const l = slots({ now: at('2026-10-31T12:00:00Z'), to: undefined, r: ny })
  assert.equal(new Set(l).size, l.length)
  for (let i = 1; i < l.length; i++) assert.ok(l[i] - l[i - 1] >= 30 * 6e4)
})

test('a window up to midnight', () => {
  const l = iso(slots({ r: { weekly: { 4: [['23:00', '24:00']] }, tz: 'Europe/Moscow' } }))
  assert.deepEqual(l, ['2026-12-24T20:00:00.000Z', '2026-12-24T20:30:00.000Z'])
})
