'use client'

import { useEffect, useState } from 'react'
import { TimePicker } from '@/components/booking/TimePicker'
import { Dialog, post, Select, useLang, useT } from '@/components/ui'
import type { CallItem } from '@/lib/admin'
import { dateIn, shortWords, timeIn, toMin, toTime, zoned } from '@/lib/time'
import { LIMITS } from '@/lib/types'
import { DatePick, useA, useAct } from './kit'

/** any date and time of the day, in the owner's zone */
export function AnyTime({ tz, value, onChange }: { tz: string; value: { date: string; time: string }; onChange: (v: { date: string; time: string }) => void }) {
  const t = useA().offer, today = dateIn(new Date(), tz)
  return (
    <div className="anytime">
      <DatePick value={value.date} min={today} onPick={(date) => onChange({ ...value, date })} />
      <div className="field"><span className="label">{t.time}</span><Select label={t.time} value={value.time} options={Array.from({ length: 96 }, (_, i) => toTime(i * 15)).map((x) => ({ value: x, label: x }))} onChange={(time) => onChange({ ...value, time })} /></div>
    </div>
  )
}
export const momentOf = (v: { date: string; time: string }, tz: string) => zoned(v.date, toMin(v.time), tz)?.getTime() ?? null

/** Another time for a call: an offer the guest answers, or a move that is already agreed. */
export function Offer({ call: c, tz, onClose }: { call: CallItem; tz: string; onClose: () => void }) {
  const a = useA(), t = a.offer, d = useT(), lang = useLang(), { act, busy } = useAct()
  const [mode, setMode] = useState<'free' | 'any'>('free'), [slots, setSlots] = useState<number[] | null>(null), [zone, setZone] = useState(tz)
  const [picked, setPicked] = useState<number | null>(null), [own, setOwn] = useState({ date: dateIn(new Date(c.startsAt), tz) < dateIn(new Date(), tz) ? dateIn(new Date(), tz) : dateIn(new Date(c.startsAt), tz), time: timeIn(new Date(c.startsAt), tz) })
  const [ask, setAsk] = useState(!!c.email), [message, setMessage] = useState(''), [overlap, setOverlap] = useState(false)
  useEffect(() => { void post<number[]>('/api/admin/slots', { except: c.id }).then((r) => { const l = r.ok ? r.data : []; setSlots(l); if (!l.length) setMode('any') }) }, [c.id])
  const at = mode === 'free' ? picked : momentOf(own, tz)
  const send = async (force = false) => {
    if (at === null) return
    const r = await act('offer', { id: c.id, at, ask, message, force }, { ok: ask ? a.card.offered : a.card.moved, quiet: ['overlap'] })
    if (r.ok) onClose(); else if (r.error === 'overlap') setOverlap(true)
  }
  return (
    <Dialog wide title={t.title} onClose={onClose} foot={<>
      <button type="button" className="btn" onClick={onClose}>{a.cancel}</button>
      <button type="button" className="btn btn--main" disabled={at === null || !!busy} data-busy={busy || undefined} onClick={() => send(overlap)}>{overlap ? t.anyway : ask ? t.send : t.move}{at !== null && `: ${shortWords(new Date(at), tz, lang)}`}</button></>}>
      <div className="seg" role="group" style={{ alignSelf: 'start' }}>{(['free', 'any'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setOverlap(false) }}>{t[m]}</button>)}</div>
      {mode === 'any' ? <AnyTime tz={tz} value={own} onChange={(v) => { setOwn(v); setOverlap(false) }} /> : slots ? <div><TimePicker slots={slots} tz={zone} onTz={setZone} value={picked} onPick={(v) => { setPicked(v); setOverlap(false) }} /></div> : <p className="hint">{d.loading}</p>}
      {c.email && <div className="radios" role="radiogroup" aria-label={t.title}>
        {([[true, t.ask, t.askHint], [false, t.now, t.nowHint]] as const).map(([v, label, hint]) => <label key={label} className="radio"><input type="radio" name="how" checked={ask === v} onChange={() => setAsk(v)} /><span><b>{label}</b><small>{hint}</small></span></label>)}
      </div>}
      {c.email && <div className="field"><label htmlFor="offer-msg">{t.message}<small>{d.optional}</small></label><textarea id="offer-msg" className="input" rows={3} maxLength={LIMITS.reason} value={message} onChange={(e) => setMessage(e.target.value)} /></div>}
      {overlap && <p className="note note--amber" role="alert">{t.overlap}</p>}
    </Dialog>
  )
}

export function CancelDialog({ call: c, onClose }: { call: CallItem; onClose: () => void }) {
  const a = useA(), t = a.card, d = useT(), { act, busy } = useAct(), [reason, setReason] = useState('')
  return (
    <Dialog title={t.cancelTitle} onClose={onClose} foot={<><button type="button" className="btn" onClick={onClose}>{d.my.keep}</button><button type="button" className="btn btn--red-solid" disabled={!!busy} data-busy={busy || undefined} onClick={async () => { if ((await act('cancel', { id: c.id, reason }, { ok: t.cancelled })).ok) onClose() }}>{c.status === 'pending' ? a.calls.decline : t.cancelCall}</button></>}>
      <p>{c.email ? t.cancelText : t.cancelPlain}</p>
      {c.email && <div className="field"><label htmlFor="cancel-why">{t.reason}<small>{d.optional}</small></label><textarea id="cancel-why" className="input" rows={3} maxLength={LIMITS.reason} value={reason} onChange={(e) => setReason(e.target.value)} /></div>}
    </Dialog>
  )
}
