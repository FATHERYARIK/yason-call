import 'server-only'
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { appSecret } from './env'

const sign = (purpose: string, data: string) => createHmac('sha256', appSecret()).update(`${purpose}\n${data}`).digest('base64url')
export const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

/** no vowels and no look-alikes: readable aloud, never a word; 14 characters are about 66 bits */
const ABC = 'bcdfghjkmnpqrstvwxz23456789'
export function newCode() {
  let out = ''
  while (out.length < 14) for (const b of randomBytes(24)) if (b < 243 && out.length < 14) out += ABC[b % 27]
  return out
}
export const CODE_RE = /^[a-z0-9]{8,24}$/

/**
 * The key in a guest's letters, `<code>.<signature>`: lets them move or cancel this one booking. It is not stored
 * (a copy of the database manages nothing), and the room's link, which guests pass on to colleagues, does not contain it.
 */
export const manageKey = (code: string) => `${code}.${sign('manage', code).slice(0, 27)}`
export function readManageKey(key: unknown): string | null {
  if (typeof key !== 'string' || key.length > 64) return null
  const [code, sig, more] = key.split('.')
  return code && sig && more === undefined && CODE_RE.test(code) && same(sig, sign('manage', code).slice(0, 27)) ? code : null
}

/** a guest's identity in the room: made from a random id kept in their tab, so nobody can take another's place by it */
export const guestIdentity = (code: string, device: string) => `g-${sign('guest', `${code}\n${device}`).slice(0, 22)}`
export const HOST_IDENTITY = 'host'


// ── the SMTP password: AES-256-GCM, bound to the server it is for, so it is never sent to another one ──
const sealKey = () => Buffer.from(hkdfSync('sha256', appSecret(), 'yason-call', 'smtp-password-v1', 32))
export function seal(plain: string, bind: string) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', sealKey(), iv)
  c.setAAD(Buffer.from(bind))
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')
}
export function unseal(sealed: string, bind: string): string | null {
  try {
    const b = Buffer.from(sealed, 'base64'), d = createDecipheriv('aes-256-gcm', sealKey(), b.subarray(0, 12), { authTagLength: 16 })
    d.setAAD(Buffer.from(bind))
    d.setAuthTag(b.subarray(12, 28))
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
  } catch { return null }
}
