import test from 'node:test'
import assert from 'node:assert/strict'
import { scryptSync } from 'node:crypto'

const { foreign, hashPassword, passwordOk } = await import('../lib/password')

test('a password: ours, and a hash brought from another service with its own cost', async () => {
  const ours = await hashPassword('correct horse battery')
  assert.ok(!foreign(ours) && (await passwordOk('correct horse battery', ours)) && !(await passwordOk('Correct horse battery', ours)))
  // node's defaults: N 16384, r 8, p 1
  const salt = 'a1b2c3', brought = `scrypt:16384:8:1$${salt}$${scryptSync('Пароль-1', salt, 64).toString('hex')}`
  assert.ok(foreign(brought) && (await passwordOk('Пароль-1', brought)) && !(await passwordOk('Пароль-2', brought)))
  // no such account: the check runs all the same and never passes
  assert.ok(!(await passwordOk('', 'scrypt$0$0')) && !(await passwordOk('0', 'scrypt$0$0')))
})
