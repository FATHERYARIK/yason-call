'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { Dialog, Icon, post, toast, useLang, useNow, useT } from '@/components/ui'
import type { MyCall } from '@/lib/guest'
import { cap, dayWords, lengthWords, shortWords, timeIn, tzWords } from '@/lib/time'
import { LIMITS } from '@/lib/types'
import { TimePicker } from './TimePicker'

const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '')

/** One booking in its guest's hands: what is agreed, the way into the call, accept, move, cancel. */
export function Manage({ call: c, link, room, event }: { call: MyCall; link: string; room: string; event: string }) {
  const d = useT(), t = d.my, lang = useLang(), router = useRouter(), now = useNow(15), [, start] = useTransition()
  const [busy, setBusy] = useState(''), [view, setView] = useState<'card' | 'move'>('card'), [ask, setAsk] = useState(false), [reason, setReason] = useState('')
  const [slots, setSlots] = useState<number[] | null>(null), [at, setAt] = useState<number | null>(null), [tz, setTz] = useState(c.tz), [problem, setProblem] = useState('')

  // the host may have answered while the page was open
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible') start(() => router.refresh()) }
    document.addEventListener('visibilitychange', again)
    const timer = setInterval(again, 60_000)
    return () => { document.removeEventListener('visibilitychange', again); clearInterval(timer) }
  }, [router])

  async function act(action: string, data: object, ok: string) {
    setBusy(action); setProblem('')
    const r = await post('/api/manage', { key: link, action, ...data })
    setBusy('')
    if (!r.ok) { setProblem(d.errors[r.error]); if (r.error === 'taken' || r.error === 'time') { setAt(null); void loadSlots() } else if (r.error === 'state' || r.error === 'past') router.refresh(); return }
    setView('card'); setAsk(false); toast(ok); router.refresh()
  }
  async function loadSlots() { const r = await post<number[]>('/api/manage', { key: link, action: 'slots' }); if (r.ok) setSlots(r.data); else setProblem(d.errors[r.error]) }
  const openMove = () => { setView('move'); setAt(null); setProblem(''); void loadSlots(); scrollTo({ top: 0 }) }

  const len = c.endsAt - c.startsAt
  const w = {
    day: (x: number) => cap(dayWords(new Date(x), tz, lang)), time: (x: number) => timeIn(new Date(x), tz), short: (x: number) => shortWords(new Date(x), tz, lang), length: lengthWords(len / 6e4, lang),
  }
  const when = (x: number) => <>{w.day(x)}<br />{w.time(x)}–{w.time(x + len)}<small>{tzWords(tz, lang, new Date(x))}</small></>
  const alert = problem && <p className="note note--red" role="alert">{problem}</p>

  if (view === 'move') return (
    <div className="card my" style={{ maxWidth: 720 }}>
      <div className="bk-head"><h1>{t.moveTitle}</h1><button type="button" className="btn btn--small" onClick={() => setView('card')}><Icon name="left" />{d.back}</button></div>
      {alert}
      {slots ? <TimePicker slots={slots} tz={tz} onTz={setTz} value={at} onPick={setAt} /> : <div className="empty" aria-busy="true"><p>{problem ? '' : d.loading}</p></div>}
      {at && <div className="move-bar"><p><b>{w.day(at)}, {w.time(at)}</b></p><button type="button" className="btn btn--main btn--big" disabled={!!busy} data-busy={busy || undefined} onClick={() => act('move', { at }, t.moved)}>{busy ? t.saving : t.moveSave}</button></div>}
    </div>
  )

  const open = c.status === 'confirmed' && now !== null && now >= c.opensAt && now < c.endsAt + 72e5
  const head: Record<MyCall['status'], [string, string, string, 'check' | 'clock' | 'close' | 'calendar']> = {
    confirmed: [t.confirmed, c.email ? t.confirmedText(c.email) : t.confirmedPlain, ' my-mark--green', 'check'], pending: [t.pending, t.pendingText, ' my-mark--amber', 'clock'], proposed: [t.proposed, t.proposedText, ' my-mark--amber', 'calendar'],
    cancelled: [t.cancelled, t.cancelledText, '', 'close'], done: [t.done, t.doneText, ' my-mark--green', 'check'], noshow: [t.noshow, t.noshowText, '', 'clock'],
  }
  const [title, text, tone, icon] = head[c.status]
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: event, dates: `${stamp(c.startsAt)}/${stamp(c.endsAt)}`, details: room, location: room })}`

  return (
    <div className="card my">
      <span className={`my-mark${tone}`}><Icon name={icon} /></span>
      <div><h1>{title}</h1><p>{text}</p></div>
      {alert}
      <dl className="dl">
        {c.status === 'proposed' && c.proposedAt ? <>
          <div><dt>{t.offered}</dt><dd>{when(c.proposedAt)}</dd></div>
          <div><dt>{t.was}</dt><dd className="plain"><s>{w.short(c.startsAt)}</s></dd></div>
        </> : <div><dt>{t.when}</dt><dd>{when(c.startsAt)}</dd></div>}
        <div><dt>{d.book.length}</dt><dd>{w.length}</dd></div>
        {c.live && <div><dt>{t.where}</dt><dd>{t.whereText}</dd></div>}
        {c.message && <div><dt>{t.message}</dt><dd className="plain">{c.message}</dd></div>}
        {c.comment && <div><dt>{t.topic}</dt><dd className="plain">{c.comment}</dd></div>}
      </dl>
      {c.status === 'proposed' && c.live && <div className="acts"><button type="button" className="btn btn--main btn--big" disabled={!!busy} data-busy={busy === 'accept' || undefined} onClick={() => act('accept', { at: c.proposedAt }, t.accepted)}><Icon name="check" />{t.accept}</button><button type="button" className="btn btn--big" disabled={!!busy} onClick={openMove}>{t.move}</button></div>}
      {c.status === 'confirmed' && c.live && <>
        {open
          ? <a className="btn btn--main btn--big" href={`/r/${c.code}`} onClick={() => { try { if (!localStorage.getItem('call-name')) localStorage.setItem('call-name', c.name) } catch { /* blocked storage */ } }}><Icon name="video" />{t.open}</a>
          : <p className="note"><Icon name="video" /><span><b>{t.openAt(w.short(c.opensAt))}</b><br />{t.openHint}</span></p>}
        <div><p className="label">{t.calendar}</p><div className="acts"><a className="btn" href={google} target="_blank" rel="noopener noreferrer">{t.google}</a><a className="btn" href={`/api/calendar/${link}`}>{t.file}</a></div></div>
      </>}
      {c.live && <div className="acts acts--bare">
        {c.status !== 'proposed' && <button type="button" className="btn btn--bare" onClick={openMove}>{t.move}</button>}
        <button type="button" className="btn btn--bare" onClick={() => { setProblem(''); setAsk(true) }}>{t.cancel}</button>
      </div>}
      {!c.live && c.status !== 'done' && <a className="btn btn--main" href="/">{t.again}</a>}
      {ask && (
        <Dialog title={t.cancelTitle} onClose={() => setAsk(false)} foot={<><button type="button" className="btn" onClick={() => setAsk(false)}>{t.keep}</button><button type="button" className="btn btn--red-solid" disabled={!!busy} data-busy={busy || undefined} onClick={() => act('cancel', { reason }, t.cancelled)}>{t.cancel}</button></>}>
          <p>{t.cancelText}</p>
          <div className="field"><label htmlFor="why">{t.reason}<small>{d.optional}</small></label><textarea id="why" className="input" rows={3} maxLength={LIMITS.reason} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          {alert}
        </Dialog>
      )}
    </div>
  )
}
