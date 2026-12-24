import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
process.env.APP_SECRET = 'x'.repeat(40)
process.env.APP_URL = 'https://call.example.com'
process.env.SSO_URL = 'https://example.com/admin/sso?via=calls'
process.env.SSO_SECRET = 'shared-secret-shared-secret-shared-secret'

const { useMemoryDb, all, insert } = await import('../lib/db')
const { askUrl, endShared, KEY_RE, leaveUrl, makeTicket, newKey, ssoOn, stateOf, takeTicket } = await import('../lib/sso')
const { ownPage } = await import('../lib/http')

const now = () => Math.floor(Date.now() / 1000)
const key = newKey(), state = stateOf(key), sid = 'a1b2c3d4e5f6a7b8'
const good = () => ({ act: 'in' as const, state, sid, until: now() + 86400 })
const b64 = (v: object | string) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
/** a ticket as a stranger could write it: any header, any signature */
const forge = (head: object, body: object, secret: string | null) => { const t = `${b64(head)}.${b64(body)}`; return `${t}.${secret === null ? '' : createHmac('sha256', secret).update(t).digest('base64url')}` }
beforeEach(() => useMemoryDb())

test('a ticket lets in once, and only the browser that asked', () => {
  assert.ok(ssoOn() && KEY_RE.test(key) && state !== key && !state.includes(key))
  const t = makeTicket(good())
  assert.equal(takeTicket(t, 'in', [stateOf(newKey())]), null, 'another browser')
  assert.equal(takeTicket(t, 'in', ['']), null, 'a browser that never asked')
  assert.equal(takeTicket(t, 'in'), null)
  assert.equal(takeTicket(t, 'in', [stateOf(newKey()), state])?.sid, sid)
  assert.equal(takeTicket(t, 'in', [state]), null, 'the second time')
})

test('a ticket that is not quite right is refused', () => {
  const body = { aud: 'https://call.example.com', iat: now(), exp: now() + 60, jti: 'j'.repeat(20), ...good() }, HS = { alg: 'HS256', typ: 'JWT' }, S = process.env.SSO_SECRET!
  const no = (why: string, t: unknown) => assert.equal(takeTicket(t, 'in', [state]), null, why)
  no('nothing', undefined); no('not text', { a: 1 }); no('empty', ''); no('dots', '..'); no('too long', 'a'.repeat(3000))
  no('no signature', forge(HS, body, null)); no('alg none', forge({ alg: 'none' }, body, '')); no('alg none, signed', forge({ alg: 'none' }, body, S)); no('another secret', forge(HS, body, 'another-secret-another-secret-another'))
  const [h, , sig] = forge(HS, body, S).split('.')
  no('the text changed after signing', `${h}.${b64({ ...body, until: now() + 9e6 })}.${sig}`)
  no('a tail', `${forge(HS, body, S)}.x`)
  no('for another service', forge(HS, { ...body, aud: 'https://other.example.com' }, S)); no('aud as a list', forge(HS, { ...body, aud: ['https://call.example.com'] }, S))
  no('run out', forge(HS, { ...body, exp: now() - 1 }, S)); no('made for a year', forge(HS, { ...body, exp: now() + 31e6 }, S)); no('no term', forge(HS, { ...body, exp: undefined }, S)); no('term as text', forge(HS, { ...body, exp: String(now() + 60) }, S))
  no('not said when made', forge(HS, { ...body, iat: undefined }, S)); no('made in the future', forge(HS, { ...body, iat: now() + 200, exp: now() + 260 }, S)); no('made long ago for long', forge(HS, { ...body, iat: now() - 400 }, S))
  no('no number', forge(HS, { ...body, jti: undefined }, S)); no('a short number', forge(HS, { ...body, jti: '1' }, S))
  no('no state', forge(HS, { ...body, state: undefined }, S)); no('state as a list', forge(HS, { ...body, state: [state] }, S))
  no('no session', forge(HS, { ...body, sid: undefined }, S)); no('an odd session', forge(HS, { ...body, sid: "x' OR 1=1 --aaaaaaaa" }, S)); no('a session that is over', forge(HS, { ...body, until: now() - 5 }, S))
  no('a ticket for signing out', makeTicket({ act: 'out', sid, state })); no('our own way out', new URL(leaveUrl(true)).searchParams.get('out'))
  // and the same one, whole, is fine: the refusals above were for their own reasons
  assert.ok(takeTicket(forge(HS, body, S), 'in', [state]))
})

test('signing out on the other site ends what began from it', () => {
  assert.equal(takeTicket(makeTicket(good()), 'out'), null, 'a ticket for signing in')
  assert.equal(takeTicket(makeTicket({ act: 'out' }), 'out'), null, 'nobody named')
  assert.equal(takeTicket(makeTicket({ act: 'out', sid, all: 'false' as never }), 'out'), null, 'text instead of yes or no')
  assert.equal(takeTicket(makeTicket({ act: 'leave', all: true }), 'out'), null, 'our own way out, sent back to us')
  assert.equal(takeTicket(makeTicket({ act: 'out', all: true }), 'out')?.all, true)
  const u = insert('users', { email: 'owner', password: 'x', createdAt: 1 }), row = (id: string, sso: string | null) => insert('sessions', { id, userId: u, createdAt: 1, seenAt: 1, expiresAt: 9e15, sso })
  row('one', sid); row('two', sid); row('other', 'ffffffffffffffff'); row('password', null)
  const left = () => all<{ id: string }>('SELECT id FROM sessions ORDER BY id').map((s) => s.id)
  endShared(sid); assert.deepEqual(left(), ['other'], 'what began from it, and by the password')
  endShared(null); assert.deepEqual(left(), [])
  // a ticket given out a moment before the sign-out does not work a moment after
  assert.equal(takeTicket(makeTicket(good()), 'in', [state]), null, 'that session is over')
  const fresh = { ...good(), sid: 'c'.repeat(32) }
  assert.equal(takeTicket(makeTicket({ ...fresh, iat: now() - 2 }), 'in', [state]), null, 'given out before all were ended')
  assert.equal(takeTicket(makeTicket(fresh), 'in', [state]), null, 'in the very same second')
  assert.ok(takeTicket(makeTicket({ ...fresh, iat: now() + 1 }), 'in', [state]), 'and a sign-in after that is fine')
})

test('the addresses keep what the owner wrote in them, and lead only to our own pages', () => {
  const u = new URL(askUrl(key, '/admin/history'))
  assert.equal(u.origin + u.pathname, 'https://example.com/admin/sso'); assert.equal(u.searchParams.get('via'), 'calls'); assert.equal(u.searchParams.get('state'), state); assert.ok(!u.href.includes(key))
  for (const v of ['/admin', '/admin/calls/12', '/r/n4jb5h76kgvhfk']) assert.equal(ownPage(v), v)
  for (const v of ['//evil.example', 'https://evil.example/admin', '/\\evil.example', '/adminevil.example', '/admin?x=//evil.example', '/admin/..%2f', '/admin\nSet-Cookie:a', '/login', '', null, ['/admin']]) assert.equal(ownPage(v), '/admin', String(v))
})
