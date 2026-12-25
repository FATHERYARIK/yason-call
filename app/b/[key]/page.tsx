import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Manage } from '@/components/booking/Manage'
import { Shell } from '@/components/Shell'
import { callByCode } from '@/lib/calls'
import { myCall } from '@/lib/guest'
import { readManageKey } from '@/lib/keys'
import { saveLinks } from '@/lib/letters'
import { brandView, pageContext, pageMeta, wordsFor } from '@/lib/page'
import { getSettings } from '@/lib/settings'

export async function generateMetadata(): Promise<Metadata> { return pageMeta(getSettings(), wordsFor((await pageContext()).lang).my.title) }
export default async function Page({ params }: PageProps<'/b/[key]'>) {
  const { key } = await params, code = readManageKey(decodeURIComponent(key)), c = code ? callByCode(code) : undefined
  if (!c) notFound()
  const { lang, theme } = await pageContext(), s = getSettings()
  return <Shell brand={brandView(s)} lang={lang} theme={theme}><Manage call={myCall(c)} link={key} save={saveLinks(s, c)} /></Shell>
}
