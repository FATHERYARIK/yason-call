import { onAccent } from '@/lib/color'
import { getSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'
/** The tab's icon in the accent colour. */
export function GET() {
  const a = getSettings().brand.accent
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="9" fill="${a}"/><g fill="${onAccent(a)}"><rect x="6" y="10" width="13" height="12" rx="3"/><path d="M21 14.200 25.200 11.600a.5.5 0 0 1 .8.400v8a.5.5 0 0 1-.8.400L21 17.800z"/></g></svg>`, {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600' },
  })
}
