import type { Metadata } from 'next'
import { Schedule } from '@/components/admin/Schedule'
import { freeCount } from '@/lib/admin'
import { requireUser } from '@/lib/auth'
import { pageContext } from '@/lib/page'
import { getDays, getSettings } from '@/lib/settings'
import { dateIn } from '@/lib/time'
import { adminDict } from '@/locales/admin'

export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].nav.schedule } }
export default async function Page() {
  await requireUser('/admin/schedule')
  const { lang } = await pageContext(), s = getSettings(), today = dateIn(new Date(), s.schedule.tz)
  return <><header className="adm-head"><h1>{adminDict[lang].nav.schedule}</h1></header><div className="narrow"><Schedule stored={s.schedule} days={[...getDays(today)].map(([date, windows]) => ({ date, windows }))} today={today} free={freeCount(s)} /></div></>
}
