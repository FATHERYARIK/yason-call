import '@fontsource-variable/manrope'
import '@/styles/base.css'
import '@/styles/booking.css'
import type { Metadata, Viewport } from 'next'
import { LangProvider, Toasts } from '@/components/ui'
import { artLinks } from '@/lib/art'
import { accentVars } from '@/lib/color'
import { APP_URL } from '@/lib/env'
import { pageContext, pageMeta } from '@/lib/page'
import { getSettings } from '@/lib/settings'

// every page depends on the settings and carries its own nonce: nothing is made at build time
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await pageContext(), s = getSettings(), t = s.texts[lang], art = artLinks(s.brand)
  return {
    metadataBase: new URL(APP_URL), ...pageMeta(s, t.title, t.intro), title: { default: `${t.title}, ${s.brand.name}`, template: `%s, ${s.brand.name}` }, description: t.intro,
    icons: { icon: art.icon, apple: art.touch }, formatDetection: { telephone: false, email: false, address: false },
  }
}
export async function generateViewport(): Promise<Viewport> {
  const { theme } = await pageContext(), light = '#f4f5f8', dark = '#131419'
  return {
    width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content',
    themeColor: theme === 'auto' ? [{ media: '(prefers-color-scheme: light)', color: light }, { media: '(prefers-color-scheme: dark)', color: dark }] : theme === 'dark' ? dark : light,
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { lang, theme } = await pageContext(), { accent, clock, week } = getSettings().brand
  return (
    <html lang={lang} data-theme={theme} style={accentVars(accent) as React.CSSProperties}>
      <body><LangProvider lang={lang} formats={{ clock, week }}>{children}<Toasts /></LangProvider></body>
    </html>
  )
}
