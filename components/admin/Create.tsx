'use client'

import { useState } from 'react'
import { PhoneInput } from '@/components/PhoneInput'
import { CopyButton, Dialog, Icon, Select, useLang, useT } from '@/components/ui'
import { dateIn, lengthWords, type Lang } from '@/lib/time'
import { LANGS, LIMITS } from '@/lib/types'
import { publicDict } from '@/locales/public'
import { useA, useAct } from './kit'
import { AnyTime, momentOf } from './Offer'

export function CreateButton({ guestLang, ...rest }: { tz: string; origin: string; duration: number; guestLang: Lang }) {
  const [open, setOpen] = useState(false), a = useA()
  return <><button type="button" className="btn btn--main" onClick={() => setOpen(true)}><Icon name="plus" />{a.calls.create}</button>{open && <Create {...rest} guestLang={guestLang} onClose={() => setOpen(false)} />}</>
}

function Create({ tz, origin, duration, guestLang, onClose }: { tz: string; origin: string; duration: number; guestLang: Lang; onClose: () => void }) {
  const a = useA(), t = a.create, d = useT(), lang = useLang(), { act, busy } = useAct()
  const [mode, setMode] = useState<'now' | 'later'>('now'), [f, setF] = useState({ title: '', name: '', email: '', phone: '', comment: '', duration, lang: guestLang }), [own, setOwn] = useState({ date: dateIn(new Date(Date.now() + 864e5), tz), time: '12:00' })
  const [bad, setBad] = useState(''), [overlap, setOverlap] = useState(false), [made, setMade] = useState<{ id: number; code: string } | null>(null)
  const set = (p: Partial<typeof f>) => { setF((x) => ({ ...x, ...p })); setBad('') }
  const go = async () => {
    const start = mode === 'now' ? null : momentOf(own, tz)
    const r = await act<{ id: number; code: string }>('create', { ...f, start, tz, force: overlap }, { quiet: ['overlap', 'name', 'email', 'phone', 'past'] })
    if (r.ok) setMade(r.data); else if (r.error === 'overlap') setOverlap(true); else setBad(d.errors[r.error])
  }
  if (made) return (
    <Dialog title={mode === 'now' ? t.ready : t.planned} onClose={onClose} foot={mode === 'now' ? <a className="btn btn--main" href={`/r/${made.code}`}><Icon name="video" />{a.calls.join}</a> : <a className="btn btn--main" href={`/admin/calls/${made.id}`}>{a.open}</a>}>
      <p>{mode === 'now' ? t.readyText : a.card.roomHint}</p>
      <div className="linkbox"><code>{origin}/r/{made.code}</code><CopyButton text={`${origin}/r/${made.code}`} /></div>
    </Dialog>
  )
  const input = (k: 'title' | 'name' | 'email', label: string, hint: string, max: number, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <div className="field"><label htmlFor={`new-${k}`}>{label}{k !== 'name' && <small>{d.optional}</small>}</label><input id={`new-${k}`} className="input" autoComplete="off" maxLength={max} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} {...more} />{hint && <p className="hint">{hint}</p>}</div>
  return (
    <Dialog wide={mode === 'later'} title={t.title} onClose={onClose} foot={<><button type="button" className="btn" onClick={onClose}>{a.cancel}</button><button type="button" className="btn btn--main" disabled={!!busy} data-busy={busy || undefined} onClick={go}>{overlap ? a.offer.anyway : mode === 'now' ? t.open : t.plan}</button></>}>
      <div className="seg" role="group" style={{ alignSelf: 'start' }}>{(['now', 'later'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setOverlap(false); setBad('') }}>{t[m]}</button>)}</div>
      {mode === 'now' ? input('title', t.topic, t.topicHint, LIMITS.title) : <>
        <AnyTime tz={tz} value={own} onChange={(v) => { setOwn(v); setOverlap(false); setBad('') }} />
        <div className="two">
          <div className="field"><span className="label">{t.length}</span><Select label={t.length} value={f.duration} options={[...new Set([15, 30, 45, 60, 90, 120, duration])].sort((x, y) => x - y).map((n) => ({ value: n, label: lengthWords(n, lang) }))} onChange={(n) => { set({ duration: n }); setOverlap(false) }} /></div>
          {input('name', t.name, '', LIMITS.name)}
          {input('email', t.email, t.emailHint, LIMITS.email, { type: 'email', inputMode: 'email' })}
          <div className="field"><label htmlFor="new-phone">{t.phone}<small>{d.optional}</small></label><PhoneInput id="new-phone" className="input" autoComplete="off" value={f.phone} onChange={(phone) => set({ phone })} /></div>
        </div>
        {f.email && <div className="field"><span className="label">{t.lang}</span><div className="chips">{LANGS.map((l) => <label key={l} className="chip"><input type="radio" name="new-lang" checked={f.lang === l} onChange={() => set({ lang: l })} />{publicDict[l].langName}</label>)}</div></div>}
        {input('title', t.topic, t.topicHint, LIMITS.title)}
        <div className="field"><label htmlFor="new-comment">{t.comment}<small>{d.optional}</small></label><textarea id="new-comment" className="input" rows={3} maxLength={LIMITS.comment} value={f.comment} onChange={(e) => set({ comment: e.target.value })} /></div>
      </>}
      {bad && <p className="note note--red" role="alert">{bad}</p>}
      {overlap && <p className="note note--amber" role="alert">{a.offer.overlap}</p>}
    </Dialog>
  )
}
