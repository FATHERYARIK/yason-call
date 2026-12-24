import type { Metadata } from 'next'
import { Widget } from '@/components/admin/Widget'
import { requireUser } from '@/lib/auth'
import { APP_URL } from '@/lib/env'
import { pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { adminDict } from '@/locales/admin'

export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].nav.widget } }
export default async function Page() {
  await requireUser('/admin/widget')
  const { lang } = await pageContext(), s = getSettings()
  return <><header className="adm-head"><div><h1>{adminDict[lang].nav.widget}</h1><p className="muted">{adminDict[lang].widget.text}</p></div></header><div className="narrow narrow--wide"><Widget origin={APP_URL} langs={s.brand.langs} sites={s.widget.sites} open={s.schedule.open} /></div></>
}
