import type { Metadata } from 'next'
import { Shell } from '@/components/Shell'
import { brandView, pageContext, wordsFor } from '@/lib/page'
import { getSettings } from '@/lib/settings'

export async function generateMetadata(): Promise<Metadata> { return { title: wordsFor((await pageContext()).lang).notFound.title } }
export default async function NotFound() {
  const { lang, theme } = await pageContext(), t = wordsFor(lang).notFound
  return <Shell brand={brandView(getSettings())} lang={lang} theme={theme}><div className="card my"><h1>{t.title}</h1><p>{t.text}</p><a className="btn btn--main" href="/">{t.home}</a></div></Shell>
}
