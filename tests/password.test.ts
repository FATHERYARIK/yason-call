import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { scryptSync } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const { easy, foreign, hashPassword, passwordOk } = await import('../lib/password')

test('a password: ours, and a hash brought from another service with its own cost', async () => {
  const ours = await hashPassword('correct horse battery')
  assert.ok(!foreign(ours) && (await passwordOk('correct horse battery', ours)) && !(await passwordOk('Correct horse battery', ours)))
  // node's defaults: N 16384, r 8, p 1
  const salt = 'a1b2c3', brought = `scrypt:16384:8:1$${salt}$${scryptSync('Пароль-1', salt, 64).toString('hex')}`
  assert.ok(foreign(brought) && (await passwordOk('Пароль-1', brought)) && !(await passwordOk('Пароль-2', brought)))
  // no such account: the check runs all the same and never passes
  assert.ok(!(await passwordOk('', 'scrypt$0$0')) && !(await passwordOk('0', 'scrypt$0$0')))
})

test('a password that is guessed first is not taken', () => {
  for (const p of ['1234567890', 'aaaaaaaaaaaa', 'qwertyuiop', 'Password2026!', 'qwerty123456', '0987654321', 'Margarita2026', 'йцукенгшщз', 'Пароль12345', 'abcdefghij12', 'admin-admin', 'passwordpassword']) assert.ok(easy(p, 'margarita@example.com'), p)
  for (const p of ['correct horse battery', 'k3Dq-password-9fXw', 'синий чайник едет', 'Tr0ub4dor&3', '7f2b9c41de', 'vW3nQz8rLk']) assert.ok(!easy(p, 'margarita@example.com'), p)
  const start = performance.now(); easy('abcd'.repeat(128), 'x'); easy('qwer1'.repeat(102), 'x'); assert.ok(performance.now() - start < 500)
})

test('a forgotten password: the script gives one that works, and signs everybody out', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yason-call-')), file = path.join(dir, 'calls.db')
  try {
    const db = new DatabaseSync(file)
    db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, password TEXT); CREATE TABLE sessions (id TEXT, userId INTEGER);
      INSERT INTO users VALUES (1, 'owner@example.com', 'old'); INSERT INTO sessions VALUES ('a', 1)`)
    db.close()
    const said = execFileSync(process.execPath, ['--no-warnings', 'scripts/password.mjs'], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' })
    const after = new DatabaseSync(file), { password } = after.prepare('SELECT password FROM users').get() as { password: string }
    assert.match(said, /Login: owner@example\.com/)
    assert.ok(await passwordOk(/New password: (\S+)/.exec(said)![1], password))
    assert.equal(after.prepare('SELECT count(*) n FROM sessions').get()!.n, 0)
    after.close()
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})
