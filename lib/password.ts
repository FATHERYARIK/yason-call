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

const RUNS = ['01234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', 'абвгдежзийклмнопрстуфхцчшщъыьэюя', 'йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'].flatMap((r) => [r, [...r].reverse().join('')])
const WORDS = ['password', 'passw0rd', 'p@ssw0rd', 'p@ssword', 'welcome', 'letmein', 'iloveyou', 'admin', 'login', 'secret', 'dragon', 'monkey', 'football', 'пароль', 'привет', 'админ', 'любовь']
/**
 * What is guessed first: the login itself, common words, rows of the keyboard, one character over and over. Without
 * them at least six characters must be left. No rules about capitals and digits: they make passwords worse, not better.
 */
export function easy(password: string, login: string) {
  let rest = password.normalize('NFKC').toLowerCase()
  if (new Set(rest).size < 5) return true
  for (const w of [login.split('@')[0].toLowerCase(), ...WORDS]) if (w.length > 3) rest = rest.replaceAll(w, '')
  for (let i = 0; i < rest.length; i++) for (const r of RUNS) {
    let n = 0
    while (n < rest.length - i && r.includes(rest.slice(i, i + n + 1))) n++
    if (n > 3) { rest = rest.slice(0, i) + rest.slice(i + n); i = -1; break }
  }
  return rest.length < 6
}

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
