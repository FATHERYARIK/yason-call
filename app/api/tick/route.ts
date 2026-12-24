import { same } from '@/lib/keys'
import { tickToken } from '@/lib/tick-token'
import { tick } from '@/lib/worker'

/** Called by the timer in instrumentation.ts, inside this very process. */
export async function POST(req: Request) {
  if (!same(req.headers.get('authorization') ?? '', `Bearer ${tickToken()}`)) return new Response(null, { status: 404 })
  try { await tick() } catch (e) { console.error('[tick]', e); return new Response(null, { status: 500 }) }
  return new Response(null, { status: 204 })
}
