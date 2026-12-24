import { one } from '@/lib/db'
import { NO_STORE } from '@/lib/http'

export const dynamic = 'force-dynamic'
export function GET() {
  try { one('SELECT 1'); return Response.json({ ok: true }, { headers: NO_STORE }) } catch { return Response.json({ ok: false }, { status: 500, headers: NO_STORE }) }
}
