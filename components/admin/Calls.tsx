'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Icon, useLang, useT } from '@/components/ui'
import type { CallItem } from '@/lib/admin'
import { cap, dateWords, lengthWords, shortWords, timeIn } from '@/lib/time'
import { channelName } from '@/lib/types'
import { publicDict } from '@/locales/public'
import { useA, useAct } from './kit'
import { CancelDialog, Offer } from './Offer'

export const TONE: Record<CallItem['status'], string> = { pending: 'amber', confirmed: 'green', proposed: 'blue', cancelled: '', done: 'green', noshow: '' }
const minutes = (c: CallItem) => (c.endsAt - c.startsAt) / 6e4

/** One call in a list: time, who, what about, and what can be done with it right here. */
export function CallLine({ call: c, tz, day }: { call: CallItem; tz: string; day?: boolean }) {
  const a = useA(), t = a.calls, lang = useLang(), d = useT(), { act, busy } = useAct(), [open, setOpen] = useState<'offer' | 'cancel' | null>(null)
  const who = c.title && c.name ? `${c.name}, ${c.title}` : c.name || c.title || d.room.instant
  const contact = [c.channel && channelName(c.channel, publicDict[lang].channel), c.handle].filter(Boolean).join(' ')
  return (
    <li className="line">
      <div className="line-when num"><b>{timeIn(new Date(c.startsAt), tz)}</b><span>{day ? shortWords(new Date(c.startsAt), tz, lang).split(',')[0] : c.kind === 'instant' ? '' : lengthWords(minutes(c), lang)}</span></div>
      <Link className="line-main" href={`/admin/calls/${c.id}`}>
        <b>{who}{c.fresh && <span className="pill pill--blue">{t.fresh}</span>}</b>
        {contact && <span>{contact}</span>}
        {c.comment && <span className="line-text">{c.comment}</span>}
        {c.kind === 'instant' && c.status === 'confirmed' && !c.live && <span>{t.empty}</span>}
        {c.status === 'proposed' && c.proposedAt && <span>{t.offered}: {shortWords(new Date(c.proposedAt), tz, lang)}</span>}
      </Link>
      <div className="line-acts">
        {c.live && <span className="pill pill--green">{t.people(c.live.people)}</span>}
        {c.status === 'pending' && !c.live && <>
          <button type="button" className="btn btn--small btn--main" disabled={!!busy} data-busy={busy === 'confirm' || undefined} onClick={() => act('confirm', { id: c.id }, { ok: a.card.confirmed })}>{t.confirm}</button>
          <button type="button" className="btn btn--small" onClick={() => setOpen('offer')}>{t.other}</button>
          <button type="button" className="btn btn--small btn--bare" onClick={() => setOpen('cancel')}>{t.decline}</button>
        </>}
        {c.kind === 'instant' && c.status === 'confirmed' && !c.live && <button type="button" className="btn btn--small btn--bare" disabled={!!busy} data-busy={busy === 'end' || undefined} onClick={() => act('end', { id: c.id }, { ok: t.ended })}>{t.end}</button>}
        {c.status === 'confirmed' && <a className={`btn btn--small${c.live ? ' btn--main' : ''}`} href={`/r/${c.code}`}><Icon name="video" />{t.join}</a>}
      </div>
      {open === 'offer' && <Offer call={c} tz={tz} onClose={() => setOpen(null)} />}
      {open === 'cancel' && <CancelDialog call={c} onClose={() => setOpen(null)} />}
    </li>
  )
}

/** Calls ahead, a heading for every day. */
export function ByDay({ calls, tz, today, tomorrow }: { calls: (CallItem & { date: string })[]; tz: string; today: string; tomorrow: string }) {
  const t = useA().calls, lang = useLang(), dates = [...new Set(calls.map((c) => c.date))]
  return dates.map((d) => (
    <section key={d} className="group"><h2 className="day">{d === today ? `${t.today}, ${dateWords(d, lang, { day: 'numeric', month: 'long' })}` : d === tomorrow ? `${t.tomorrow}, ${dateWords(d, lang, { day: 'numeric', month: 'long' })}` : cap(dateWords(d, lang))}</h2>
      <ul className="card lines">{calls.filter((c) => c.date === d).map((c) => <CallLine key={c.id} call={c} tz={tz} />)}</ul></section>
  ))
}

export function OpenBooking({ schedule, label, main }: { schedule: object; label: string; main?: boolean }) {
  const { act, busy } = useAct(), a = useA()
  return <button type="button" className={`btn btn--small${main ? ' btn--main' : ''}`} disabled={!!busy} data-busy={busy || undefined} onClick={() => act('settings', { section: 'schedule', value: { ...schedule, open: true } }, { ok: a.saved })}>{label}</button>
}
