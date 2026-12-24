'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Shell } from '@/components/Shell'
import { Icon, useLang, useNow, useT } from '@/components/ui'
import type { BrandView } from '@/lib/page'
import { shortWords, timeIn } from '@/lib/time'
import type { ErrorCode, ThemeChoice } from '@/lib/types'

export type RoomView = { code: string; kind: 'booking' | 'instant'; title: string; host: string; isHost: boolean; door: 'open' | ErrorCode; startsAt: number; endsAt: number; opensAt: number; locked: boolean; link: string; card: string }
// the video library is big and only needed by those who are let in
const Call = dynamic(() => import('./Call'), { ssr: false, loading: () => <Waiting /> })
function Waiting() { const t = useT(); return <div className="page"><div className="empty" style={{ margin: 'auto' }} aria-busy="true"><p>{t.loading}</p></div></div> }

export function RoomApp({ view, brand, theme }: { view: RoomView; brand: BrandView; theme: ThemeChoice }) {
  const d = useT(), t = d.room, lang = useLang(), router = useRouter(), now = useNow(5)
  const [wasOpen, setWasOpen] = useState(view.door === 'open') // once inside, a refresh of the page's data must not throw anybody out
  useEffect(() => { if (view.door === 'open') setWasOpen(true) }, [view.door])
  // the page opens by itself: at the time, or when the host confirms the call
  const wait = view.door === 'early' || view.door === 'state'
  useEffect(() => {
    if (!wait || now === null) return
    if (view.door === 'state' || now >= view.opensAt) router.refresh()
  }, [wait, view.door, view.opensAt, now, router])

  if (wasOpen) return <Call view={view} brand={brand} theme={theme} />
  const tz = now ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'
  const [title, text] = view.door === 'early' ? [t.soon, now ? t.soonText(new Date(view.opensAt).toDateString() === new Date(now).toDateString() ? timeIn(new Date(view.opensAt), tz) : shortWords(new Date(view.opensAt), tz, lang)) : '']
    : view.door === 'state' ? [t.notYet, t.notYetText] : view.door === 'over' ? [t.ended, d.errors.over] : [d.errors[view.door as ErrorCode], '']
  return (
    <Shell brand={brand} lang={lang} theme={theme}>
      <div className="card my">
        <span className="my-mark"><Icon name={wait ? 'clock' : 'video'} /></span>
        <h1>{title}</h1>{text && <p>{text}</p>}
        {wait && now && <dl className="dl"><div><dt>{t.startsAt}</dt><dd>{shortWords(new Date(view.startsAt), tz, lang)}</dd></div></dl>}
        {!wait && <a className="btn" href={view.card || '/'}>{view.card ? t.toCard : d.my.again}</a>}
      </div>
    </Shell>
  )
}
