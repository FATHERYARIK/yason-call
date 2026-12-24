import 'server-only'
import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './env'

/**
 * One SQLite file, through the driver built into Node: no database server to run, no native module to compile.
 * The driver is synchronous, so a transaction can never be interleaved with another request: that alone makes a
 * double booking impossible while one process serves the site (run a single instance).
 */
// The schema, step by step. Never edit a step that has shipped: add a new one, it runs on the next start.
const MIGRATIONS = [`
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, createdAt INTEGER NOT NULL) STRICT;
-- id is the SHA-256 of the cookie: a copy of the database signs nobody in
CREATE TABLE sessions (id TEXT PRIMARY KEY, userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, createdAt INTEGER NOT NULL, seenAt INTEGER NOT NULL, expiresAt INTEGER NOT NULL, agent TEXT NOT NULL DEFAULT '') STRICT;

-- a date with its own hours instead of the weekly ones; [] = a day off
CREATE TABLE days (date TEXT PRIMARY KEY, windows TEXT NOT NULL) STRICT;

CREATE TABLE calls (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,              -- the room's address, /r/<code>; managing the booking takes a signed key (lib/keys.ts)
  reqId TEXT UNIQUE,                      -- made by the form: a repeated submit returns the same booking
  kind TEXT NOT NULL DEFAULT 'booking',   -- booking | instant
  status TEXT NOT NULL,                   -- pending | confirmed | proposed | cancelled | done | noshow
  startsAt INTEGER NOT NULL, endsAt INTEGER NOT NULL,
  proposedAt INTEGER, proposedNote TEXT,  -- the time the host offers instead (status proposed)
  title TEXT, name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT '', handle TEXT NOT NULL DEFAULT '', comment TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL, tz TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',          -- the host's private notes
  cancelledBy TEXT, cancelReason TEXT,
  seq INTEGER NOT NULL DEFAULT 0,         -- revision of the calendar event
  agreedAt INTEGER NOT NULL,              -- when the present time was agreed
  metAt INTEGER,                          -- host and guest were in the room together
  locked INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 1,
  consentAt INTEGER, createdAt INTEGER NOT NULL
) STRICT;
CREATE INDEX calls_time ON calls(status, startsAt);
CREATE INDEX calls_start ON calls(startsAt);
CREATE INDEX calls_email ON calls(email, createdAt);

CREATE TABLE log (id INTEGER PRIMARY KEY, callId INTEGER NOT NULL REFERENCES calls(id) ON DELETE CASCADE, at INTEGER NOT NULL, actor TEXT NOT NULL, type TEXT NOT NULL, data TEXT) STRICT;
CREATE INDEX log_call ON log(callId, at);

-- one LiveKit room session: from the first person in to the last one out
CREATE TABLE visits (id INTEGER PRIMARY KEY, callId INTEGER NOT NULL REFERENCES calls(id) ON DELETE CASCADE, sid TEXT NOT NULL UNIQUE, startedAt INTEGER NOT NULL, endedAt INTEGER) STRICT;
CREATE INDEX visits_call ON visits(callId, startedAt);
CREATE TABLE people (id INTEGER PRIMARY KEY, visitId INTEGER NOT NULL REFERENCES visits(id) ON DELETE CASCADE, sid TEXT NOT NULL UNIQUE, identity TEXT NOT NULL, name TEXT NOT NULL, host INTEGER NOT NULL DEFAULT 0, kicked INTEGER NOT NULL DEFAULT 0, joinedAt INTEGER NOT NULL, leftAt INTEGER) STRICT;
CREATE INDEX people_visit ON people(visitId);

-- letters: written in the same transaction as the change they tell about, sent by the worker with retries
CREATE TABLE mails (
  id INTEGER PRIMARY KEY, callId INTEGER NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,               -- one letter of a kind per change
  kind TEXT NOT NULL, recipient TEXT NOT NULL, subject TEXT NOT NULL, html TEXT NOT NULL, body TEXT NOT NULL,
  ics TEXT, icsMethod TEXT, expiresAt INTEGER, attempts INTEGER NOT NULL DEFAULT 0, nextAt INTEGER NOT NULL,
  sentAt INTEGER, failedAt INTEGER, error TEXT, createdAt INTEGER NOT NULL
) STRICT;
CREATE INDEX mails_queue ON mails(nextAt) WHERE sentAt IS NULL AND failedAt IS NULL;
CREATE INDEX mails_call ON mails(callId, createdAt);
`, `
-- the mailbox behind an address, without "+tag": limits are counted by it
ALTER TABLE calls ADD COLUMN box TEXT NOT NULL DEFAULT '';
UPDATE calls SET box = email;
DROP INDEX calls_email;
CREATE INDEX calls_box ON calls(box, createdAt);
-- the host has ended the call for everyone: guests cannot open the room again
ALTER TABLE calls ADD COLUMN ended INTEGER NOT NULL DEFAULT 0;
CREATE INDEX log_at ON log(at);
`, `
-- a session begun by the shared sign-in: the other site's session it came from, and when that one runs out
ALTER TABLE sessions ADD COLUMN sso TEXT;
ALTER TABLE sessions ADD COLUMN until INTEGER;
CREATE INDEX sessions_sso ON sessions(sso) WHERE sso IS NOT NULL;
`]

type Store = { db: DatabaseSync; cache: Map<string, StatementSync>; depth: number; writes: number }
const g = globalThis as unknown as { __store?: Store }

export function openDb(file: string): Store {
  // not `import`: bundlers do not know this built-in module yet
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
  const db = new DatabaseSync(file, { enableForeignKeyConstraints: true, timeout: 5000 })
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA secure_delete = ON;')
  // SQLite folds the case of Latin letters only: the search needs it for every alphabet
  db.function('fold', { deterministic: true }, (v) => String(v ?? '').toLowerCase().replace(/ё/g, 'е'))
  const at = () => (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version
  if (at() < MIGRATIONS.length) {
    db.exec('BEGIN EXCLUSIVE')
    try {
      for (let v = at(); v < MIGRATIONS.length; v++) db.exec(`${MIGRATIONS[v]}\nPRAGMA user_version = ${v + 1};`)
      db.exec('COMMIT')
    } catch (e) { db.exec('ROLLBACK'); throw e }
  }
  return { db, cache: new Map(), depth: 0, writes: 0 }
}

function store() {
  if (!g.__store) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 })
    g.__store = openDb(path.join(DATA_DIR, 'calls.db'))
  }
  return g.__store
}
/** for tests */
export function useMemoryDb() { g.__store = openDb(':memory:') }

function prep(sql: string) {
  const s = store()
  let st = s.cache.get(sql)
  if (!st) s.cache.set(sql, (st = s.db.prepare(sql)))
  return st
}
type Args = Record<string, SQLInputValue> | SQLInputValue[]
const bind = (a?: Args) => (a === undefined ? [] : Array.isArray(a) ? a : [a]) as SQLInputValue[]
export const all = <T>(sql: string, a?: Args) => prep(sql).all(...bind(a)) as T[]
export const one = <T>(sql: string, a?: Args) => prep(sql).get(...bind(a)) as T | undefined
/** goes up with every change of the data: what was counted from it before may be old */
export const writes = () => store().writes
const wrote = (n: number) => { if (n) store().writes++; return n }
/** returns the number of changed rows */
export const run = (sql: string, a?: Args) => wrote(Number(prep(sql).run(...bind(a)).changes))
/** column names come from the code, never from a request */
export function insert(table: string, row: Record<string, SQLInputValue>) {
  const k = Object.keys(row)
  wrote(1)
  return Number(prep(`INSERT INTO ${table} (${k.join(', ')}) VALUES (${k.map(() => '?').join(', ')})`).run(...Object.values(row)).lastInsertRowid)
}
export const update = (table: string, id: number, row: Record<string, SQLInputValue>) =>
  wrote(Number(prep(`UPDATE ${table} SET ${Object.keys(row).map((x) => `${x} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(row), id).changes))

/** All or nothing. `fn` must not await: the lock is held by staying on the thread. */
export function tx<T>(fn: () => T): T {
  const s = store()
  if (s.depth) return fn()
  s.db.exec('BEGIN IMMEDIATE')
  s.depth = 1
  try {
    const r = fn()
    if (r instanceof Promise) throw new Error('A transaction must not be async')
    s.db.exec('COMMIT')
    return r
  } catch (e) {
    s.db.exec('ROLLBACK')
    throw e
  } finally { s.depth = 0 }
}

/** A clean copy of the whole database in data/backups, one a day, the last seven kept. */
export function backup(day: string) {
  const dir = path.join(DATA_DIR, 'backups')
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  const file = path.join(dir, `calls-${day}.db`)
  if (fs.existsSync(file)) return
  store().db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`)
  fs.chmodSync(file, 0o600)
  for (const old of fs.readdirSync(dir).filter((f) => /^calls-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -7)) fs.rmSync(path.join(dir, old))
}
