import type { Metadata } from 'next'
import Link from 'next/link'
import { ByDay, CallLine, OpenBooking } from '@/components/admin/Calls'
import { CreateButton } from '@/components/admin/Create'
import { Refresh } from '@/components/admin/kit'
import { Icon } from '@/components/ui/icons'
import { overview, readiness, type CallItem } from '@/lib/admin'
import { requireUser } from '@/lib/auth'
import { one } from '@/lib/db'
import { APP_URL } from '@/lib/env'
import { pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { addDays, dateIn, tzWords } from '@/lib/time'
import { adminDict } from '@/locales/admin'

export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].nav.calls } }
export default async function Page() {
  await requireUser()
  const { lang } = await pageContext(), a = adminDict[lang], t = a.calls, s = getSettings(), tz = s.schedule.tz, o = overview(), r = await readiness(s)
  const today = dateIn(new Date(), tz), empty = !o.live.length && !o.answer.length && !o.waiting.length && !o.next.length
  const fresh = !s.schedule.open && !one('SELECT 1 FROM calls LIMIT 1') // a new install: show what is left to do
  const steps: [boolean, string, string][] = [[r.brand, a.start.brand, '/admin/settings'], [r.schedule, a.start.schedule, '/admin/schedule'], [r.mail, a.start.mail, '/admin/settings?tab=mail'], [r.video, a.start.video, '']]
  const group = (title: string, list: CallItem[], day = false) => !!list.length && <section className="group"><h2>{title}</h2><ul className="card lines">{list.map((c) => <CallLine key={c.id} call={c} tz={tz} day={day} />)}</ul></section>
  return (
    <>
      <Refresh />
      <header className="adm-head"><div><h1>{a.nav.calls}</h1><p className="muted">{tzWords(tz, lang)}</p></div><CreateButton tz={tz} origin={APP_URL} duration={s.schedule.durations[0]} guestLang={s.brand.langs[0]} /></header>
      {fresh ? (
        <section className="card start"><h2>{a.start.title}</h2><p className="muted">{a.start.text}</p>
          <ol>{steps.map(([ok, label, href]) => <li key={label} className={ok ? 'is-ok' : ''}><span className="start-mark">{ok && <Icon name="check" />}</span><span>{label}{!ok && !href && <small>{a.start.videoText}</small>}</span>{!ok && href && <Link className="btn btn--small" href={href}>{a.start.do}</Link>}</li>)}
            <li><span className="start-mark" /><span>{a.start.open}</span><OpenBooking schedule={s.schedule} label={t.openIt} main={steps.every((x) => x[0])} /></li></ol></section>
      ) : <>
        {!s.schedule.open && <div className="note note--amber"><span>{t.closed}</span><OpenBooking schedule={s.schedule} label={t.openIt} /></div>}
        {!r.mail && <div className="note note--amber"><span>{t.mailOff}</span><Link className="btn btn--small" href="/admin/settings?tab=mail">{a.start.do}</Link></div>}
        {!r.video && <div className="note note--amber"><span>{t.videoOff}</span></div>}
      </>}
      {group(t.live, o.live)}
      {group(t.answer, o.answer, true)}
      {group(t.waiting, o.waiting, true)}
      <ByDay calls={o.next.map((c) => ({ ...c, date: dateIn(new Date(c.startsAt), tz) }))} tz={tz} today={today} tomorrow={addDays(today, 1)} />
      {empty && !fresh && <div className="card empty"><Icon name="calendar" /><h2>{t.none}</h2><p>{t.noneText}</p></div>}
    </>
  )
}
