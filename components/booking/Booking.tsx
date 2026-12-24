'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Icon, post, useLang, useT } from '@/components/ui'
import type { BookingView } from '@/lib/page'
import { cap, dayWords, lengthWords, timeIn, tzWords } from '@/lib/time'
import { LIMITS, type Channel, type ErrorCode } from '@/lib/types'
import { TimePicker, useZone } from './TimePicker'

type Fields = { name: string; email: string; phone: string; channel: Channel | ''; handle: string; comment: string; consent: boolean; website: string }
/** which field an answer of the server is about */
const FIELD: Partial<Record<ErrorCode, keyof Fields>> = { name: 'name', email: 'email', phone: 'phone', channel: 'channel', comment: 'comment', consent: 'consent' }
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))

/** The booking: pick a time, leave the details, done. The same component is the page and the widget. */
export function Booking({ view, slots: first, duration: start, prefill, embed }: { view: BookingView; slots: number[]; duration: number; prefill: { name: string; email: string; comment: string }; embed?: boolean }) {
  const d = useT(), t = d.book, lang = useLang()
  const [tz, setTz] = useZone(view.tz)
  const [duration, setDuration] = useState(start), [slots, setSlots] = useState(first)
  const [at, setAt] = useState<number | null>(null), [step, setStep] = useState<'time' | 'form' | 'done'>('time')
  const [f, setF] = useState<Fields>({ ...prefill, phone: '', channel: view.form.channels.length === 1 ? view.form.channels[0] : '', handle: '', consent: false, website: '' })
  const [errs, setErrs] = useState<Partial<Record<keyof Fields, string>>>({}), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ key: string; status: string } | null>(null)
  const reqId = useRef(''), top = useRef<HTMLDivElement>(null), form = useRef<HTMLFormElement>(null), id = useId()

  const load = useCallback(async (n: number) => {
    try { const j = await (await fetch(`/api/slots?duration=${n}`)).json(); if (j.ok) setSlots(j.data) } catch { /* the times already shown stay; booking checks again */ }
  }, [])
  // the page may be open for long: the free times are asked for again
  useEffect(() => {
    if (step !== 'time' || !view.open) return
    const again = () => { if (document.visibilityState === 'visible') void load(duration) }
    const timer = setInterval(again, 60_000)
    document.addEventListener('visibilitychange', again)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', again) }
  }, [step, duration, load, view.open])
  // the browser's "back" leads from the form to the calendar, not away from the page
  useEffect(() => {
    if (embed) return
    const back = () => setStep((s) => (s === 'form' ? 'time' : s))
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [embed])

  const go = (s: 'time' | 'form' | 'done') => { setStep(s); requestAnimationFrame(() => { const y = top.current?.getBoundingClientRect().top ?? 0; if (y < 0) top.current!.scrollIntoView({ block: 'start' }) }) }
  const pick = (v: number) => {
    setAt(v); setProblem('')
    reqId.current = newId()
    if (!embed) history.pushState(null, '', '#details')
    go('form')
  }
  const back = () => (!embed && location.hash === '#details' ? history.back() : go('time'))
  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => { setF((x) => ({ ...x, [k]: v })); if (errs[k]) setErrs((e) => ({ ...e, [k]: undefined })) }

  const needPhone = view.form.phone === 'required' || f.channel === 'whatsapp' || f.channel === 'max' || f.channel === 'phone'
  function check(): Partial<Record<keyof Fields, string>> {
    const e: Partial<Record<keyof Fields, string>> = {}, digits = f.phone.replace(/\D/g, '').length
    if (f.name.trim().length < 2) e.name = d.errors.name
    if (!/^\S+@\S+\.\S{2,}$/.test(f.email.trim())) e.email = d.errors.email
    if (view.form.phone !== 'off' && (needPhone || (f.channel === 'telegram' && !f.handle.trim()) || f.phone.trim()) && (digits < 8 || digits > 15)) e.phone = d.errors.phone
    if (view.form.channel === 'required' && !f.channel) e.channel = d.errors.channel
    if (view.form.comment === 'required' && f.comment.trim().length < 3) e.comment = d.errors.comment
    if (view.form.consent && !f.consent) e.consent = d.errors.consent
    return e
  }
  const showErrors = (e: Partial<Record<keyof Fields, string>>) => {
    setErrs(e)
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
  }
  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    if (busy || at === null) return
    const e = check()
    if (Object.keys(e).length) return showErrors(e)
    setBusy(true); setProblem('')
    const r = await post<{ key: string; status: string }>('/api/book', { reqId: reqId.current, start: at, duration, ...f, tz, lang })
    if (r.ok) {
      window.parent !== window && window.parent.postMessage({ type: 'yason-call:booked' }, '*')
      if (!embed) { location.replace(`/b/${r.data.key}`); return }
      setResult(r.data); go('done'); setBusy(false)
      return
    }
    setBusy(false)
    const field = FIELD[r.error]
    if (field) return showErrors({ [field]: d.errors[r.error] })
    setProblem(d.errors[r.error])
    if (r.error === 'taken' || r.error === 'time' || r.error === 'closed') { void load(duration); setAt(null); if (embed) go('time'); else back() }
  }

  const when = at !== null && <li className="is-picked"><Icon name="calendar" /><span>{cap(dayWords(new Date(at), tz, lang))}<br />{timeIn(new Date(at), tz)}–{timeIn(new Date(at + duration * 6e4), tz)}</span></li>
  const err = (k: keyof Fields) => errs[k] ? <p className="err" id={`${id}-${k}-e`}>{errs[k]}</p> : null
  const inv = (k: keyof Fields) => ({ 'aria-invalid': !!errs[k] || undefined, 'aria-describedby': errs[k] ? `${id}-${k}-e` : undefined })
  const opt = (need: string) => (need === 'optional' ? <small>{d.optional}</small> : null)

  return (
    <div className={`card bk${step === 'form' ? ' is-form' : ''}`} ref={top}>
      <section className="bk-about">
        {(view.photo || view.role) && (
          <div className="bk-who">{view.photo && <img src={`/files/${view.photo}`} alt="" width={60} height={60} />}<div><b>{view.host}</b>{view.role && <span>{view.role}</span>}</div></div>
        )}
        <h1>{view.title}</h1>
        {view.intro && <p>{view.intro}</p>}
        <ul className="facts">
          {(view.durations.length === 1 || step !== 'time') && <li><Icon name="clock" />{lengthWords(duration, lang)}</li>}
          <li><Icon name="video" />{t.video}</li>
          {step !== 'time' && when}
          {step !== 'time' && <li><Icon name="globe" />{tzWords(tz, lang, at ? new Date(at) : undefined)}</li>}
        </ul>
      </section>

      <section className="bk-main">
        {problem && <p className="note note--red" role="alert">{problem}</p>}
        {!view.open ? <div className="empty"><Icon name="calendar" /><h2>{t.closedTitle}</h2><p>{t.closedText}</p></div>
          : step === 'time' ? (
            <>
              {view.durations.length > 1 && (
                <fieldset className="chips">
                  <legend className="sr">{t.length}</legend>
                  {view.durations.map((n) => <label key={n} className="chip"><input type="radio" name={`${id}-len`} checked={n === duration} onChange={() => { setDuration(n); setAt(null); void load(n) }} />{lengthWords(n, lang)}</label>)}
                </fieldset>
              )}
              <TimePicker slots={slots} tz={tz} onTz={setTz} value={at} onPick={pick} />
            </>
          ) : step === 'form' ? (
            <>
              <div className="bk-head"><h2>{t.details}</h2><button type="button" className="btn btn--small" onClick={back}><Icon name="left" />{t.change}</button></div>
              <form className="form" ref={form} onSubmit={submit} noValidate>
                <div className="field"><label htmlFor={`${id}-name`}>{t.name}</label><input id={`${id}-name`} className="input" autoComplete="name" maxLength={LIMITS.name} value={f.name} onChange={(e) => set('name', e.target.value)} {...inv('name')} />{err('name')}</div>
                <div className="field"><label htmlFor={`${id}-email`}>{t.email}</label><input id={`${id}-email`} className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={LIMITS.email} value={f.email} onChange={(e) => set('email', e.target.value)} {...inv('email')} />{err('email') ?? <p className="hint">{t.emailHint}</p>}</div>
                {view.form.channel !== 'off' && view.form.channels.length > 1 && (
                  <fieldset className="wide" id={`${id}-channel`}>
                    <legend className="label">{t.channel}{opt(view.form.channel)}</legend>
                    <div className="chips">{view.form.channels.map((c) => <label key={c} className="chip"><input type="radio" name={`${id}-ch`} value={c} checked={f.channel === c} onChange={() => set('channel', c)} {...inv('channel')} />{d.channel[c]}</label>)}</div>
                    {err('channel')}
                  </fieldset>
                )}
                {view.form.phone !== 'off' && <div className={`field${f.channel === 'telegram' ? '' : ' wide'}`}><label htmlFor={`${id}-phone`}>{t.phone}{!needPhone && opt('optional')}</label><input id={`${id}-phone`} className="input" type="tel" inputMode="tel" autoComplete="tel" maxLength={LIMITS.phone} value={f.phone} onChange={(e) => set('phone', e.target.value)} {...inv('phone')} />{err('phone') ?? <p className="hint">{t.phoneHint}</p>}</div>}
                {f.channel === 'telegram' && <div className="field"><label htmlFor={`${id}-handle`}>{t.handle}{opt('optional')}</label><input id={`${id}-handle`} className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="@name" maxLength={LIMITS.handle} value={f.handle} onChange={(e) => set('handle', e.target.value)} /><p className="hint">{t.handleHint}</p></div>}
                {view.form.comment !== 'off' && <div className="field wide"><label htmlFor={`${id}-comment`}>{t.comment}{opt(view.form.comment)}</label><textarea id={`${id}-comment`} className="input" rows={4} maxLength={LIMITS.comment} placeholder={t.commentHint} value={f.comment} onChange={(e) => set('comment', e.target.value)} {...inv('comment')} />{err('comment')}</div>}
                <label className="hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} /></label>
                {view.form.consent && (
                  <div className="wide">
                    <label className="check"><input type="checkbox" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} {...inv('consent')} /><span>{t.consent[0]}<a href={view.privacy} target="_blank" rel="noopener">{t.consent[1]}</a>{t.consent[2]}</span></label>
                    {err('consent')}
                  </div>
                )}
                <div className="wide"><button className="btn btn--main btn--big" disabled={busy} data-busy={busy || undefined}>{busy ? t.submitting : t.submit}</button></div>
              </form>
            </>
          ) : result && (
            <div className="empty" role="status">
              <span className="my-mark my-mark--green" style={{ marginBottom: 8 }}><Icon name="check" /></span>
              <h2>{result.status === 'pending' ? d.my.pending : d.my.confirmed}</h2>
              <p>{result.status === 'pending' ? d.my.pendingText : d.my.confirmedText(f.email)}</p>
              <a className="btn" style={{ marginTop: 12 }} href={`/b/${result.key}`} target="_blank" rel="noopener">{d.my.title}<Icon name="out" /></a>
            </div>
          )}
      </section>
    </div>
  )
}
