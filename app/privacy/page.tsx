import type { Metadata } from 'next'
import { Shell } from '@/components/Shell'
import { brandView, pageContext, wordsFor } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { senderAddress } from '@/lib/smtp'

export async function generateMetadata(): Promise<Metadata> { return { title: wordsFor((await pageContext()).lang).privacy.title } }
export default async function Page() {
  const { lang, theme } = await pageContext(), s = getSettings(), t = wordsFor(lang).privacy, mail = senderAddress(s)
  return (
    <Shell brand={brandView(s)} lang={lang} theme={theme}>
      <article className="card prose">
        <h1>{t.title}</h1>
        <h2>{t.what}</h2><p>{t.whatText}</p>
        <h2>{t.why}</h2><p>{t.whyText}</p>
        <h2>{t.video}</h2><p>{t.videoText}</p>
        <h2>{t.cookies}</h2><p>{t.cookiesText}</p>
        {mail && <><h2>{t.del}</h2><p>{t.delText} <a href={`mailto:${mail}`}>{mail}</a></p></>}
      </article>
    </Shell>
  )
}
