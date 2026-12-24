import { livekitReady } from '@/lib/env'
import { readBody } from '@/lib/http'
import { hooks } from '@/lib/livekit'
import { onEvent } from '@/lib/visits'

/** LiveKit tells who came and left. Every message is signed with the API secret; the signature covers the body. */
export async function POST(req: Request) {
  const text = livekitReady() ? await readBody(req, 200_000) : null
  if (!text) return new Response(null, { status: 404 })
  let event
  try { event = await hooks().receive(text.toString('utf8'), req.headers.get('authorization') ?? undefined) } catch { return new Response(null, { status: 401 }) }
  try { onEvent(event) } catch (e) { console.error('[livekit event]', e); return new Response(null, { status: 500 }) }
  return new Response(null, { status: 204 })
}
