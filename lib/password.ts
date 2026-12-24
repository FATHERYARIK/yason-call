import 'server-only'
import { randomBytes, scrypt } from 'node:crypto'
import { same } from './keys'

/**
 * Stored as scrypt$salt$hash. A hash brought from another service has its own cost, scrypt:N:r:p$salt$hash: the same
 * password works here without anybody typing it anew, and the first sign-in replaces the hash with one of ours.
 */
const COST = { N: 32768, r: 8, p: 3 }
type Cost = typeof COST
const kdf = (password: string, salt: string, cost: Cost) => new Promise<string>((ok, no) =>
  scrypt(password, salt, 64, { ...cost, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k.toString('hex')))))
// One at a time: each check takes 32 MB and a processor core for a moment, a crowd of guesses must not take them all
const q = globalThis as unknown as { __kdf?: { last: Promise<unknown>; waiting: number } }
const line = (q.__kdf ??= { last: Promise.resolve(), waiting: 0 })
const inTurn = <T,>(fn: () => Promise<T>): Promise<T> => {
  line.waiting++
  const r = line.last.then(fn).finally(() => { line.waiting-- })
  line.last = r.catch(() => null)
  return r
}
export const crowded = () => line.waiting >= 10

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  return `scrypt$${salt}$${await inTurn(() => kdf(password.normalize('NFKC'), salt, COST))}`
}
export const foreign = (stored: string) => stored.startsWith('scrypt:')
export async function passwordOk(password: string, stored: string) {
  const [scheme, salt, hash] = stored.split('$'), [, N, r, p] = scheme.split(':').map(Number)
  // another service hashed the password exactly as it was typed
  const key = await inTurn(() => (foreign(stored) ? kdf(password, salt ?? 'x', { N, r, p }) : kdf(password.normalize('NFKC'), salt ?? 'x', COST)))
  return same(key, hash ?? '')
}
