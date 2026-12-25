import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { HTTPS, LIVEKIT, PROD } from '@/lib/env'
import { getSettings } from '@/lib/settings'
import type { Lang } from '@/lib/time'
import { LANGS, type Settings, type ThemeChoice } from '@/lib/types'

/**
 * Before every page: which language and theme it is for (the page reads them from x-lang and x-theme), and the
 * headers that keep it safe. Scripts run only with this request's nonce; only /embed may be shown inside another site.
 */
const THEMES: ThemeChoice[] = ['auto', 'light', 'dark']

function pickLang(req: NextRequest, s: Settings): Lang {
  const own = /^\/(admin|login|setup)(\/|$)/.test(req.nextUrl.pathname) // the owner's pages come in every language
  const from = own ? LANGS : s.brand.langs
  for (const v of [req.nextUrl.searchParams.get('lang'), req.cookies.get('lang')?.value]) if (from.includes(v as Lang)) return v as Lang
  if (own && req.nextUrl.pathname !== '/setup') return s.brand.langs[0]
  for (const part of (req.headers.get('accept-language') ?? '').split(',').slice(0, 12)) { const l = part.trim().slice(0, 2).toLowerCase(); if (from.includes(l as Lang)) return l as Lang }
  return s.brand.langs[0]
}

export function proxy(req: NextRequest) {
  const s = getSettings(), path = req.nextUrl.pathname, embed = path === '/embed'
  const nonce = randomBytes(16).toString('base64')
  const theme = [req.nextUrl.searchParams.get('theme'), req.cookies.get('theme')?.value].find((v) => THEMES.includes(v as ThemeChoice)) ?? s.brand.theme
  const ws = LIVEKIT.publicUrl
  const csp = [
    `default-src 'none'`, `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${PROD ? '' : " 'unsafe-eval'"}`,
    PROD ? `style-src 'self' 'nonce-${nonce}'` : `style-src 'self' 'unsafe-inline'`, `style-src-attr 'unsafe-inline'`,
    `img-src 'self' data: blob:`, `font-src 'self'`, `media-src 'self' blob:`, `worker-src 'self' blob:`, `manifest-src 'self'`,
    `connect-src 'self' ${ws} ${ws.replace(/^ws/, 'http')}${PROD ? '' : ' ws:'}`,
    `frame-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`,
    ...(!embed ? [`frame-ancestors 'none'`] : s.widget.sites.length ? [`frame-ancestors 'self' ${s.widget.sites.join(' ')}`] : []),
    ...(HTTPS ? ['upgrade-insecure-requests'] : []),
  ].join('; ')

  const h = new Headers(req.headers)
  h.set('x-lang', pickLang(req, s)); h.set('x-theme', theme); h.set('x-nonce', nonce); h.set('x-path', path); h.set('Content-Security-Policy', csp)
  const res = NextResponse.next({ request: { headers: h } })
  res.headers.set('Content-Security-Policy', csp)
  // a booking's address is a key to it: it must not leak to a site the visitor goes to next
  res.headers.set('Referrer-Policy', 'no-referrer')
  res.headers.set('Permissions-Policy', path.startsWith('/r/') ? 'camera=(self), microphone=(self), display-capture=(self), geolocation=()' : 'camera=(), microphone=(), display-capture=(), geolocation=()')
  if (!embed) res.headers.set('X-Frame-Options', 'DENY')
  if (path !== '/') res.headers.set('X-Robots-Tag', 'noindex, nofollow')
  if (HTTPS) {
    res.headers.set('Strict-Transport-Security', 'max-age=31536000')
    // a site that opened this page in a window of its own gets no hold of that window
    if (!embed) res.headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  }
  return res
}

// the files by their whole names: "/embed.js/x" is a page like any other (not found) and gets the headers too
export const config = { matcher: ['/((?!api/|_next/|files/|(?:embed\\.js|icon\\.svg|touch\\.png|share\\.png|robots\\.txt|favicon\\.ico)$).*)'] }
