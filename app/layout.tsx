import '@fontsource-variable/manrope'
import '@/styles/base.css'
import '@/styles/booking.css'
import type { Metadata, Viewport } from 'next'
import { LangProvider, Toasts } from '@/components/ui'
import { accentVars } from '@/lib/color'
import { APP_URL } from '@/lib/env'
import { pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'

// every page depends on the settings and carries its own nonce: nothing is made at build time
export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await pageContext(), s = getSettings(), t = s.texts[lang]
  const title = `${t.title}, ${s.brand.name}`
  return {
    metadataBase: new URL(APP_URL), title: { default: title, template: `%s, ${s.brand.name}` }, description: t.intro,
    openGraph: { title, description: t.intro, type: 'website', siteName: s.brand.name }, icons: { icon: '/icon.svg' }, formatDetection: { telephone: false, email: false, address: false },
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
  const { lang, theme } = await pageContext()
  return (
    <html lang={lang} data-theme={theme} style={accentVars(getSettings().brand.accent) as React.CSSProperties}>
      <body><LangProvider lang={lang}>{children}<Toasts /></LangProvider></body>
    </html>
  )
}
