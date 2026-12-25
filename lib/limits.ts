import 'server-only'
import { isIPv6 } from 'node:net'

/**
 * The visitor's address as the reverse proxy saw it: X-Real-IP, else the LAST item of X-Forwarded-For (the first
 * ones are whatever the client wrote). An IPv6 visitor holds a whole /64, so those are counted by it.
 */
export function clientIp(h: Headers) {
  const chain = (h.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const ip = (h.get('x-real-ip')?.trim() || chain[chain.length - 1] || 'local').replace(/^::ffff:/i, '')
  if (!isIPv6(ip)) return ip.slice(0, 64)
  const [head, tail = ''] = ip.split('::')
  const l = head ? head.split(':') : [], r = tail ? tail.split(':') : []
  return [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r].slice(0, 4).map((x) => (parseInt(x || '0', 16) || 0).toString(16)).join(':') + '::/64'
}

const g = globalThis as unknown as { __limits?: Map<string, number[]> }
const hits: Map<string, number[]> = (g.__limits ??= new Map())
let swept = 0
/** Old entries go. Not at every request: with many addresses remembered, looking through them all is itself work a stranger could make us do. */
function sweep(now: number) {
  if (hits.size <= 5000 || now - swept < 10_000) return
  swept = now
  for (const [k, l] of hits) if (l[l.length - 1] < now - 864e5) hits.delete(k)
  // a flood of addresses must not fill the memory, nor wipe what is known about guessed passwords
  if (hits.size > 50000) for (const k of hits.keys()) if (!/^(login|setup|password):/.test(k) || hits.size > 200000) hits.delete(k)
}
/** true = within the limit (and counted). `peek` only looks. */
export function allow(key: string, max: number, minutes: number, peek = false) {
  const now = Date.now(), since = now - minutes * 6e4
  const list = (hits.get(key) ?? []).filter((t) => t > since)
  if (list.length >= max) { hits.set(key, list); return false }
  if (!peek) list.push(now)
  if (list.length) hits.set(key, list); else hits.delete(key)
  sweep(now)
  return true
}
export const forget = (key: string) => { hits.delete(key) }
