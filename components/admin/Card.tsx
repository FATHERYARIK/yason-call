'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { CopyButton, Dialog, Icon, useLang, useT } from '@/components/ui'
import type { CardView } from '@/lib/admin'
import { showPhone } from '@/lib/phone'
import { cap, dayWords, lengthWords, shortWords, timeIn, tzWords } from '@/lib/time'
import { channelName } from '@/lib/types'
import { publicDict } from '@/locales/public'
import { TONE } from './Calls'
import { useA, useAct } from './kit'
import { CancelDialog, Offer } from './Offer'

const reach = (c: CardView) => {
  const digits = c.phone.replace(/\D/g, ''), nick = c.handle.replace(/^@/, '')
  return c.channel === 'telegram' ? (/^[a-z]\w{3,31}$/i.test(nick) ? `https://t.me/${nick}` : digits ? `https://t.me/+${digits}` : '') : c.channel === 'whatsapp' ? `https://wa.me/${digits}` : ''
}

export function Card({ card: c, tz }: { card: CardView; tz: string }) {
  const a = useA(), t = a.card, d = useT(), lang = useLang(), { act, busy } = useAct(), router = useRouter()
  const [open, setOpen] = useState<'offer' | 'cancel' | 'del' | null>(null)
  const seen = useRef(false)
  useEffect(() => { if (c.fresh && !seen.current) { seen.current = true; void act('seen', { id: c.id }) } }, [c.fresh, c.id, act])
  const active = ['pending', 'confirmed', 'proposed'].includes(c.status), ahead = Math.max(c.endsAt, c.proposedAt ?? 0) > Date.now(), booking = c.kind === 'booking', w = (x: number, z = tz) => shortWords(new Date(x), z, lang)
  const link = reach(c), channel = c.channel && channelName(c.channel, publicDict[lang].channel)
  return (
    <>
      <header className="adm-head"><div><h1>{c.name || c.title || d.room.instant}</h1><p><span className={`pill${TONE[c.status] ? ` pill--${TONE[c.status]}` : ''}`}>{a.status[c.status]}</span></p></div>
        <div className="acts">
          {c.status === 'pending' && ahead && <button type="button" className="btn btn--main" disabled={!!busy} data-busy={busy === 'confirm' || undefined} onClick={() => act('confirm', { id: c.id }, { ok: t.confirmed })}>{a.calls.confirm}</button>}
          {c.status === 'confirmed' && <a className="btn btn--main" href={`/r/${c.code}`}><Icon name="video" />{a.calls.join}</a>}
          {!booking && active && !c.live && <button type="button" className="btn" disabled={!!busy} data-busy={busy === 'end' || undefined} onClick={() => act('end', { id: c.id }, { ok: a.calls.ended })}>{a.calls.end}</button>}
          {booking && active && ahead && <button type="button" className="btn" onClick={() => setOpen('offer')}>{c.status === 'pending' ? a.calls.other : t.move}</button>}
          {booking && active && ahead && <button type="button" className="btn btn--bare" onClick={() => setOpen('cancel')}>{c.status === 'pending' ? a.calls.decline : t.cancelCall}</button>}
        </div></header>

      <div className="cols">
        <div className="col">
          <section className="card pad">
            <dl className="dl">
              <div><dt>{t.when}</dt><dd>{cap(dayWords(new Date(c.startsAt), tz, lang))}<br />{timeIn(new Date(c.startsAt), tz)}{booking && <>–{timeIn(new Date(c.endsAt), tz)}, {lengthWords((c.endsAt - c.startsAt) / 6e4, lang)}</>}{booking && c.tz !== tz && <small>{t.guestTime(`${w(c.startsAt, c.tz)}, ${tzWords(c.tz, lang, new Date(c.startsAt))}`)}</small>}</dd></div>
              {c.proposedAt && <div><dt>{a.calls.offered}</dt><dd>{w(c.proposedAt)}{c.proposedNote && <small>{c.proposedNote}</small>}</dd></div>}
              {c.title && c.name && <div><dt>{a.create.topic}</dt><dd>{c.title}</dd></div>}
              {c.email && <div><dt>{publicDict[lang].channel.email}</dt><dd><a href={`mailto:${c.email}`}>{c.email}</a></dd></div>}
              {c.phone && <div><dt>{publicDict[lang].channel.phone}</dt><dd><a href={`tel:${c.phone}`}>{showPhone(c.phone)}</a></dd></div>}
              {c.channel && <div><dt>{a.settings.channel}</dt><dd>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{channel}{c.handle && ` ${c.handle}`}</a> : <>{channel} {c.handle}</>}</dd></div>}
              {c.comment && <div><dt>{t.topic}</dt><dd className="plain">{c.comment}</dd></div>}
              {c.cancelReason && <div><dt>{d.my.reason}</dt><dd className="plain">{c.cancelReason}</dd></div>}
            </dl>
          </section>
          <Notes id={c.id} stored={c.note} />
          {(booking ? !ahead : !active) && ['confirmed', 'done', 'noshow'].includes(c.status) && <section className="card pad how"><h2>{t.how}</h2><div className="acts">{(['done', 'noshow'] as const).map((s) => <button key={s} type="button" className="chip" aria-pressed={c.status === s} disabled={!!busy} onClick={() => act('mark', { id: c.id, status: s }, { ok: a.saved })}>{s === 'done' ? t.markDone : t.markNo}</button>)}</div></section>}
          {!!c.visits.length && <section className="card pad"><h2>{t.visits}</h2>{c.visits.map((v, i) => (
            <div key={v.id} className="visit">{c.visits.length > 1 && <h3>{t.visit(i + 1)}</h3>}<p className="muted">{w(v.startedAt)}{v.endedAt ? `–${timeIn(new Date(v.endedAt), tz)}` : `, ${t.inside}`}</p>
              <ul>{v.people.map((p) => <li key={p.id}><b>{p.name || '?'}</b><span className="num">{timeIn(new Date(p.joinedAt), tz)}–{p.leftAt ? timeIn(new Date(p.leftAt), tz) : ''}</span></li>)}</ul></div>))}</section>}
        </div>
        <div className="col">
          {active && <section className="card pad"><h2>{t.links}</h2>
            <div className="linkbox"><div><b>{t.room}</b><small>{t.roomHint}</small></div><CopyButton text={c.room} className="btn btn--small" /></div>
            {c.manage && <div className="linkbox"><div><b>{t.manage}</b><small>{t.manageHint}</small></div><CopyButton text={c.manage} className="btn btn--small" /></div>}
            {c.google && <a className="btn btn--small" style={{ alignSelf: 'start' }} href={c.google} target="_blank" rel="noopener noreferrer"><Icon name="calendar" />{t.calendar}</a>}</section>}
          <section className="card pad"><h2>{t.log}</h2>
            <ol className="log">{c.log.map((l) => <li key={l.id}><time className="num">{w(l.at)}</time><p>{a.log[l.actor === 'guest' ? `${l.type}ByGuest` : l.type] ?? a.log[l.type] ?? l.type}{l.data?.to && <small>{l.data.from && `${w(l.data.from)} → `}{w(l.data.to)}</small>}{(l.data?.message || l.data?.reason) && <small>{l.data.message || l.data.reason}</small>}</p></li>)}</ol></section>
          {!!c.mails.length && <section className="card pad"><h2>{t.mails}</h2>
            <ul className="mails">{c.mails.map((m) => <li key={m.id}><div><b>{a.mail[m.kind] ?? m.kind}</b><small>{m.recipient}</small>{m.failedAt && m.error && <small className="err">{m.error}</small>}</div>
              <span className={`pill${m.sentAt ? '' : m.failedAt ? ' pill--red' : ' pill--amber'}`}>{m.sentAt ? `${t.mailSent} ${timeIn(new Date(m.sentAt), tz)}` : m.failedAt ? t.mailFail : t.mailWait}</span>
              {(m.sentAt || m.failedAt) && <button type="button" className="btn btn--bare btn--small" disabled={!!busy} onClick={() => act('resend', { mail: m.id }, { ok: t.resent })}>{t.resend}</button>}</li>)}</ul></section>}
          <button type="button" className="btn btn--bare btn--red" style={{ alignSelf: 'start' }} onClick={() => setOpen('del')}><Icon name="trash" />{t.del}</button>
        </div>
      </div>
      {open === 'offer' && <Offer call={c} tz={tz} onClose={() => setOpen(null)} />}
      {open === 'cancel' && <CancelDialog call={c} onClose={() => setOpen(null)} />}
      {open === 'del' && <Dialog title={t.delTitle} onClose={() => setOpen(null)} foot={<><button type="button" className="btn" onClick={() => setOpen(null)}>{a.cancel}</button><button type="button" className="btn btn--red-solid" disabled={!!busy} data-busy={busy || undefined} onClick={async () => { if ((await act('remove', { id: c.id }, { ok: t.deleted })).ok) router.replace(active && ahead ? '/admin' : '/admin/history') }}>{a.del}</button></>}><p>{t.delText}</p></Dialog>}
    </>
  )
}

/** saved by themselves when the typing stops */
function Notes({ id, stored }: { id: number; stored: string }) {
  const a = useA(), t = a.card, { act, busy } = useAct(), [v, setV] = useState(stored), last = useRef(stored)
  useEffect(() => {
    if (v.trim() === last.current.trim()) return
    const timer = setTimeout(async () => { const sent = v; if ((await act('note', { id, text: sent })).ok) last.current = sent }, 900)
    return () => clearTimeout(timer)
  }, [v, id, act])
  return <section className="card pad"><div className="field"><label htmlFor="notes">{t.notes}<small aria-live="polite">{busy ? a.saving : v.trim() !== last.current.trim() ? '' : v ? a.saved : ''}</small></label><textarea id="notes" className="input" rows={4} maxLength={10_000} placeholder={t.notesHint} value={v} onChange={(e) => setV(e.target.value)} /></div></section>
}
