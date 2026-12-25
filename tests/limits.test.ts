import test from 'node:test'
import assert from 'node:assert/strict'

const { allow, clientIp, forget } = await import('../lib/limits')
const ip = (h: Record<string, string>) => clientIp(new Headers(h))

test('a limit counts, forgets, and looks without counting', () => {
  for (let i = 0; i < 3; i++) assert.ok(allow('a', 3, 10))
  assert.ok(!allow('a', 3, 10)); assert.ok(allow('b', 3, 10))
  for (let i = 0; i < 5; i++) assert.ok(allow('c', 1, 10, true))
  forget('a'); assert.ok(allow('a', 3, 10))
})

test('the address is the one the web server saw, not what the visitor wrote', () => {
  assert.equal(ip({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1' }), '203.0.113.7')
  assert.equal(ip({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }), '203.0.113.7')
  assert.equal(ip({ 'x-real-ip': '::ffff:203.0.113.7' }), '203.0.113.7')
  // one IPv6 visitor holds a whole /64
  assert.equal(ip({ 'x-real-ip': '2001:db8:1:2:3:4:5:6' }), ip({ 'x-real-ip': '2001:db8:1:2::9' }))
  assert.notEqual(ip({ 'x-real-ip': '2001:db8:1:2::9' }), ip({ 'x-real-ip': '2001:db8:1:3::9' }))
})

test('a flood of addresses neither slows the service down nor opens the sign-in', () => {
  for (let i = 0; i < 5; i++) assert.ok(allow('login:203.0.113.7', 5, 15))
  const start = performance.now()
  for (let i = 0; i < 60_000; i++) allow(`look:flood-${i}`, 400, 10)
  const ms = performance.now() - start
  assert.ok(ms < 5000, `60 000 requests took ${Math.round(ms)} ms`)
  assert.ok(!allow('login:203.0.113.7', 5, 15), 'the wrong passwords are still remembered')
})
