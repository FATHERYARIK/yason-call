import 'server-only'
import { APP_URL, PROD } from './env'
import type { ErrorCode } from './types'

const STATUS: Partial<Record<ErrorCode, number>> = { taken: 409, state: 409, overlap: 409, many: 429, notFound: 404, auth: 401, removed: 403, locked: 403, server: 500, video: 503 }
export const fail = (error: ErrorCode, detail?: string) => Response.json({ ok: false, error, detail }, { status: STATUS[error] ?? 400, headers: NO_STORE })
export const done = <T,>(data: T) => Response.json({ ok: true, data }, { headers: NO_STORE })
export const NO_STORE = { 'Cache-Control': 'no-store' }
/** where to go after signing in: our own pages only, whatever the address says */
export const ownPage = (to: unknown) => (typeof to === 'string' && /^\/(admin|r)(\/[\w/-]*)?$/.test(to) ? to : '/admin')

/** The whole body, or null as soon as it is longer than `max`: a request without content-length must not fill the memory. */
export async function readBody(req: Request, max: number): Promise<Buffer | null> {
  if (Number(req.headers.get('content-length') ?? 0) > max) return null
  if (!req.body) return Buffer.alloc(0)
  const parts: Uint8Array[] = []; let size = 0
  try { for await (const p of req.body as unknown as AsyncIterable<Uint8Array>) { size += p.length; if (size > max) return null; parts.push(p) } } catch { return null }
  return Buffer.concat(parts)
}

/** The body of a POST made by our own page: JSON only, from our own origin, of a sane size. null = refuse. */
export async function body(req: Request, max = 20_000): Promise<Record<string, unknown> | null> {
  const origin = req.headers.get('origin')
  if (origin ? origin !== new URL(APP_URL).origin && (PROD || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) : req.headers.get('sec-fetch-site') === 'cross-site') return null
  if (!(req.headers.get('content-type') ?? '').startsWith('application/json')) return null
  const text = (await readBody(req, max))?.toString('utf8')
  if (!text) return null
  try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null } catch { return null }
}
