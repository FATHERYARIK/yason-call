import '@/styles/room.css'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { RoomApp, type RoomView } from '@/components/room/RoomApp'
import { currentUser } from '@/lib/auth'
import { callByCode } from '@/lib/calls'
import { livekitReady } from '@/lib/env'
import { CODE_RE } from '@/lib/keys'
import { hostName, roomUrl } from '@/lib/letters'
import { allow, clientIp } from '@/lib/limits'
import { brandView, pageContext, wordsFor } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { EARLY_MIN } from '@/lib/types'
import { doorState, liveNow } from '@/lib/visits'

export async function generateMetadata(): Promise<Metadata> { return { title: wordsFor((await pageContext()).lang).room.instant } }

/** The room. Its address is made to be passed on to colleagues, so it shows nothing about the guest who booked. */
export default async function Page({ params }: PageProps<'/r/[code]'>) {
  const { code } = await params, c = CODE_RE.test(code) ? callByCode(code) : undefined
  if (!c) { allow(`room-miss:${clientIp(await headers())}`, 20, 60); notFound() }
  const { lang, theme } = await pageContext(), s = getSettings(), host = !!(await currentUser()), door = livekitReady() ? doorState(host ? { ...c, ended: 0 } : c) : 'video'
  const live = liveNow().find((x) => x.callId === c.id)
  const view: RoomView = {
    code: c.code, kind: c.kind, title: c.title || (host ? c.name : '') || '', host: hostName(s, lang), isHost: host, door: host && (door === 'early' || door === 'state') ? 'open' : door,
    startsAt: c.startsAt, endsAt: c.endsAt, opensAt: c.startsAt - EARLY_MIN * 6e4, locked: !!c.locked, link: roomUrl(c), card: host ? `/admin/calls/${c.id}` : '',
    photo: s.brand.photo, inside: { host: !!live?.hosts, guests: live?.guests ?? 0 }, // numbers only: who is inside is seen after coming in
  }
  return <RoomApp view={view} brand={brandView(s)} theme={theme} />
}
