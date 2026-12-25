import 'server-only'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { publicDict } from '@/locales/public'
import { artLinks } from './art'
import { hostName } from './letters'
import type { Lang } from './time'
import type { Settings, ThemeChoice } from './types'

/** What proxy.ts decided about this request. */
export async function pageContext() {
  const h = await headers()
  return { lang: (h.get('x-lang') || 'en') as Lang, theme: (h.get('x-theme') || 'auto') as ThemeChoice, path: h.get('x-path') ?? '/' }
}
export const wordsFor = (lang: Lang) => publicDict[lang]

/** The title of a page, and how a link to it looks in a messenger. */
export const pageMeta = (s: Settings, title: string, description?: string): Metadata => ({
  title, openGraph: { title: `${title}, ${s.brand.name}`, description, type: 'website', siteName: s.brand.name, images: [{ url: artLinks(s.brand).share, width: 1200, height: 630, alt: s.brand.name }] },
  twitter: { card: 'summary_large_image' },
})

/** What visitors may know about the settings: picked field by field, so nothing new leaks by itself. */
export type BrandView = { name: string; site: string; logo: string; logoDark: string; langs: Lang[]; privacy: string }
export const brandView = (s: Settings): BrandView => ({ name: s.brand.name, site: s.brand.site, logo: s.brand.logo, logoDark: s.brand.logoDark, langs: s.brand.langs, privacy: s.form.privacyUrl || '/privacy' })
export type BookingView = {
  host: string; role: string; title: string; intro: string; topics: string[]; photo: string; open: boolean; tz: string; durations: number[]
  form: Pick<Settings['form'], 'phone' | 'channel' | 'comment' | 'channels' | 'consent'>; privacy: string
}
export function bookingView(s: Settings, lang: Lang): BookingView {
  const t = s.texts[lang], { phone, channel, comment, channels, consent } = s.form
  return {
    host: hostName(s, lang), role: t.role, title: t.title, intro: t.intro, topics: comment === 'off' ? [] : t.topics, photo: s.brand.photo, open: s.schedule.open, tz: s.schedule.tz, durations: s.schedule.durations,
    form: { phone, channel, comment, channels, consent }, privacy: s.form.privacyUrl || '/privacy',
  }
}
