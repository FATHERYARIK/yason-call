'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { PhoneInput } from '@/components/PhoneInput'
import { Icon, post, useLang, useT, WithMail } from '@/components/ui'
import type { BookingView } from '@/lib/page'
import { wholePhone } from '@/lib/phone'
import { cap, dateIn, dateWords, dayWords, lengthWords, timeIn, tzWords } from '@/lib/time'
import { byName, channelName, LIMITS, phoneNeeded, type Channel, type ErrorCode, type SaveLinks } from '@/lib/types'
import { Smooth, useScene } from './motion'
import { SaveCall } from './SaveCall'
import { DayGrid, NoTimes, TimeGrid, useDays, useZone, ZoneButton, Zones } from './TimePicker'

type Step = 'day' | 'time' | 'topic' | 'you'
type Fields = { name: string; email: string; phone: string; channel: Channel | ''; handle: string; topics: string[]; comment: string; consent: boolean; website: string }
type Errs = Partial<Record<keyof Fields, string>>
/** which field an answer of the server is about */
const FIELD: Partial<Record<ErrorCode, keyof Fields>> = { name: 'name', email: 'email', phone: 'phone', handle: 'handle', channel: 'channel', comment: 'comment', consent: 'consent' }
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))

/**
 * The booking as a quiz: one question on the screen. The day and the time move on by themselves, the agreed time stays in
 * sight, nothing typed is lost on the way back. The same component is the page and the widget.
 */
export function Booking({ view, slots: first, duration: start, prefill, embed }: { view: BookingView; slots: number[]; duration: number; prefill: { name: string; email: string; comment: string }; embed?: boolean }) {
  const d = useT(), t = d.book, lang = useLang(), id = useId()
  const [tz, setTz] = useZone(view.tz)
  const [duration, setDuration] = useState(start), [slots, setSlots] = useState(first), days = useDays(slots, tz)
  const [day, setDay] = useState<string | null>(null), [at, setAt] = useState<number | null>(null)
  const [f, setF] = useState<Fields>({ ...prefill, topics: [], phone: '', channel: view.form.channel !== 'off' && view.form.channels.length === 1 ? view.form.channels[0] : '', handle: '', consent: false, website: '' })
  const [errs, setErrs] = useState<Errs>({}), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ status: string; save: SaveLinks } | null>(null)
  const reqId = useRef(''), top = useRef<HTMLDivElement>(null), body = useRef<HTMLFormElement>(null), moved = useRef(false)

  const askChannel = view.form.channel !== 'off' && view.form.channels.length > 1
  // only what the chosen way needs: a number, a name there, or nothing at all when it is the email already typed
  const needPhone = phoneNeeded(view.form.phone, f.channel) && (!!f.channel || view.form.channel !== 'required')
  const askPhone = needPhone || (view.form.phone === 'optional' && !f.channel && view.form.channel !== 'required'), askHandle = byName(f.channel)
  const [other, setOther] = useState(false) // the account is on another number than the one typed
  const steps = useMemo<Step[]>(() => ['day', 'time', ...(view.form.comment !== 'off' ? ['topic' as const] : []), 'you'], [view.form.comment])
  const [step, setStep] = useState<Step>('day'), n = steps.indexOf(step), last = steps[steps.length - 1]
  const { scene, cls, show } = useScene<Step | 'zone' | 'done'>('day', (s) => (s === 'zone' ? n + 0.5 : s === 'done' ? 9 : steps.indexOf(s)))
  /** set while an answer is being changed from a later question: the way leads straight back there */
  const home = useRef<Step | null>(null)
  const chosen = day && days.has(day) ? day : null, picked = at !== null && slots.includes(at)

  const load = useCallback(async (len: number) => {
    try { const j = await (await fetch(`/api/slots?duration=${len}`)).json(); if (j.ok) { setSlots(j.data); return j.data as number[] } } catch { /* the times already shown stay; booking checks again */ }
    return null
  }, [])
  // the page may be open for long: the free times are asked for again
  const looking = scene === 'day' || scene === 'time' || scene === 'zone'
  useEffect(() => {
    if (!looking || !view.open) return
    const again = () => { if (document.visibilityState === 'visible') void load(duration) }
    const timer = setInterval(again, 60_000)
    document.addEventListener('visibilitychange', again)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', again) }
  }, [looking, duration, load, view.open])

  // the browser's "back" leads to the question before, not away from the page
  const known = useRef({ day, at, steps })
  useEffect(() => { known.current = { day, at, steps } })
  const news = useRef('') // what the next question has to say first
  const see = useCallback((s: Step) => { moved.current = true; setStep(s); setProblem(news.current); news.current = ''; show(s) }, [show])
  useEffect(() => {
    if (embed) return
    if (location.hash) history.replaceState(null, '', location.pathname + location.search)
    const go = () => {
      const k = known.current, want = k.steps.find((s) => s === location.hash.slice(1)) ?? 'day'
      see(want === 'day' || (want === 'time' ? k.day : k.at !== null) ? want : 'day')
    }
    window.addEventListener('popstate', go)
    return () => window.removeEventListener('popstate', go)
  }, [embed, see])
  const forward = (s: Step) => {
    if (!embed) for (const x of steps.slice(n + 1, steps.indexOf(s) + 1)) history.pushState(null, '', `#${x}`)
    see(s)
  }
  const back = (s: Step) => { const k = n - steps.indexOf(s); if (embed || k <= 0) see(s); else history.go(-k) }

  /** the question starts with a text field, not with buttons */
  const typing = useRef(false)
  typing.current = scene === 'you' || (scene === 'topic' && !view.topics.length)
  // a new question: the eye and the screen reader start at its top; with a mouse the cursor is already in the field
  useEffect(() => {
    if (!moved.current) return
    if (embed) window.parent.postMessage({ type: 'yason-call:step' }, '*')
    else if ((top.current?.getBoundingClientRect().top ?? 0) < 0) top.current!.scrollIntoView({ block: 'start', behavior: 'smooth' })
    if (scene === 'zone') return
    const wrong = body.current?.querySelector<HTMLElement>('.scene [aria-invalid="true"]')
    const field = typing.current && matchMedia('(hover: hover) and (pointer: fine)').matches ? body.current?.querySelector<HTMLElement>('.scene input.input, .scene textarea') : null
    ;(wrong ?? field ?? body.current?.querySelector<HTMLElement>('.scene h2'))?.focus({ preventScroll: true })
  }, [scene, embed])
  // the chosen day has filled up, or is another date in the new zone
  useEffect(() => { if (scene === 'time' && step === 'time' && !chosen && slots.length) back('day') })

  const set = <K extends keyof Fields>(k: K, v: Fields[K]) => { setF((x) => ({ ...x, [k]: v })); setErrs((e) => (e[k] || (k === 'topics' && e.comment) ? { ...e, [k]: undefined, ...(k === 'topics' ? { comment: undefined } : {}) } : e)) }
  const comment = [f.topics.join(', '), f.comment.trim()].filter(Boolean).join('\n')
  function check(s: Step): Errs {
    const e: Errs = {}
    if (s === 'topic' && view.form.comment === 'required' && comment.length < 3) e.comment = d.errors.comment
    if (s === 'you' && f.name.trim().length < 2) e.name = d.errors.name
    if (s === 'you' && !/^\S+@\S+\.\S{2,}$/.test(f.email.trim())) e.email = d.errors.email
    if (s === 'you' && view.form.channel === 'required' && !f.channel) e.channel = d.errors.channel
    if (s === 'you' && askPhone && (needPhone || f.phone.trim()) && !wholePhone(f.phone)) e.phone = f.phone ? t.phoneShort : d.errors.phone
    if (s === 'you' && askHandle && !askPhone && !f.handle.trim()) e.handle = d.errors.handle
    if (s === last && view.form.consent && !f.consent) e.consent = d.errors.consent
    return e
  }
  const stepOf = (k: keyof Fields): Step => (k === 'comment' ? 'topic' : 'you')
  const showErrors = (e: Errs, s: Step) => {
    setErrs(e)
    if (s !== step) back(s)
    else requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
  }

  const pickDay = (v: string) => { setDay(v); if (at !== null && dateIn(new Date(at), tz) !== v) setAt(null); forward('time') }
  const pickTime = (v: number) => {
    setAt(v)
    reqId.current = newId()
    const to = home.current ?? steps[2]
    home.current = null
    forward(to)
  }
  const edit = () => { home.current = step; back('day') }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault()
    if (busy || scene !== step) return
    if (step === 'day' || step === 'time') { if (step === 'day' ? chosen : picked) forward(home.current && step === 'time' ? home.current : steps[n + 1]); return }
    const e = check(step)
    if (Object.keys(e).length) return showErrors(e, step)
    if (step !== last) return forward(steps[n + 1])
    if (at === null) return back('day')
    setBusy(true); setProblem('')
    const { topics: _, ...rest } = f
    const r = await post<{ key: string; status: string; save: SaveLinks }>('/api/book', { ...rest, phone: askPhone ? f.phone : '', handle: askHandle ? f.handle : '', comment, reqId: reqId.current, start: at, duration, tz, lang })
    if (r.ok) {
      if (window.parent !== window) window.parent.postMessage({ type: 'yason-call:booked' }, '*')
      if (!embed) { location.replace(`/b/${r.data.key}`); return }
      setResult(r.data); setBusy(false); moved.current = true; show('done')
      return
    }
    const field = FIELD[r.error]
    if (field) { setBusy(false); return showErrors({ [field]: d.errors[r.error] }, stepOf(field)) }
    if (r.error === 'taken' || r.error === 'time' || r.error === 'closed') {
      const fresh = await load(duration)
      home.current = step; news.current = d.errors[r.error]
      setAt(null); setBusy(false)
      return back(day && fresh?.some((x) => dateIn(new Date(x), tz) === day) ? 'time' : 'day')
    }
    setBusy(false); setProblem(d.errors[r.error])
  }

  const err = (k: keyof Fields) => errs[k] ? <p className="err" id={`${id}-${k}-e`}>{errs[k]}</p> : null
  const inv = (k: keyof Fields) => ({ 'aria-invalid': !!errs[k] || undefined, 'aria-describedby': errs[k] ? `${id}-${k}-e` : undefined })
  const opt = (need: string) => (need === 'optional' ? <small>{d.optional}</small> : null)
  const ask = (title: string, hint?: string) => <div className="qz-ask"><h2 tabIndex={-1}>{title}</h2>{hint && <p>{hint}</p>}</div>
  const when = (v: number) => `${cap(dayWords(new Date(v), tz, lang))}, ${timeIn(new Date(v), tz)}–${timeIn(new Date(v + duration * 6e4), tz)}`
  const soon = (v: number) => `${cap(dateWords(dateIn(new Date(v), tz), lang, { weekday: 'short', day: 'numeric', month: 'long' }))}, ${timeIn(new Date(v), tz)}`
  const zone = <ZoneButton tz={tz} at={at} onClick={() => { moved.current = true; show('zone') }} />
  const topicOn = (x: string) => f.topics.includes(x)

  const question = scene === 'day' ? <>
    <div className="qz-intro"><h1>{view.title}</h1>{view.intro && <p>{view.intro}</p>}</div>
    {ask(t.askDay)}
    {view.durations.length > 1 && (
      <fieldset className="chips">
        <legend className="sr">{t.length}</legend>
        {view.durations.map((x) => <label key={x} className="chip"><input type="radio" name={`${id}-len`} checked={x === duration} onChange={() => { setDuration(x); setAt(null); void load(x) }} />{lengthWords(x, lang)}</label>)}
      </fieldset>
    )}
    <DayGrid days={days} tz={tz} value={at !== null ? dateIn(new Date(at), tz) : chosen} onPick={pickDay} />
  </> : scene === 'time' ? <>
    {ask(t.askTime, chosen ? cap(dateWords(chosen, lang)) : undefined)}
    <TimeGrid times={(chosen && days.get(chosen)) || []} tz={tz} value={at} onPick={pickTime} />
  </> : scene === 'topic' ? <>
    {ask(t.askTopic, view.topics.length ? t.askTopicHint : undefined)}
    {!!view.topics.length && <div className="chips qz-topics" role="group" aria-label={t.askTopic}>{view.topics.map((x) => <label key={x} className="chip"><input type="checkbox" checked={topicOn(x)} onChange={() => set('topics', topicOn(x) ? f.topics.filter((y) => y !== x) : view.topics.filter((y) => y === x || topicOn(y)))} />{x}</label>)}</div>}
    <div className="field"><label htmlFor={`${id}-comment`} className={view.topics.length ? undefined : 'sr'}>{view.topics.length ? t.more : t.askTopic}{(view.topics.length > 0 || view.form.comment === 'optional') && opt('optional')}</label><textarea id={`${id}-comment`} className="input" rows={4} maxLength={LIMITS.comment - 400} placeholder={t.commentHint} value={f.comment} onChange={(e) => set('comment', e.target.value)} {...inv('comment')} />{err('comment')}</div>
  </> : scene === 'you' ? <>
    {ask(t.askYou)}
    <div className="qz-duo">
      <div className="field"><label htmlFor={`${id}-name`}>{t.name}</label><input id={`${id}-name`} className="input" autoComplete="name" enterKeyHint="next" maxLength={LIMITS.name} value={f.name} onChange={(e) => set('name', e.target.value)} {...inv('name')} />{err('name')}</div>
      <div className="field"><label htmlFor={`${id}-email`}>{t.email}</label><input id={`${id}-email`} className="input" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint="next" maxLength={LIMITS.email} value={f.email} onChange={(e) => set('email', e.target.value)} {...inv('email')} />{err('email')}</div>
    </div>
    {askChannel && <fieldset><legend className="label">{t.channel}{view.form.channel === 'optional' && opt('optional')}</legend>
      <div className="chips">{view.form.channels.map((c) => <label key={c} className="chip"><input type="radio" name={`${id}-ch`} value={c} checked={f.channel === c} onChange={() => { set('channel', c); setErrs((e) => ({ ...e, phone: undefined, handle: undefined })) }} {...inv('channel')} />{channelName(c, d.channel)}</label>)}</div>{err('channel')}</fieldset>}
    {(askPhone || askHandle) && <div className="qz-duo qz-more">
      {askPhone && <div className="field"><label htmlFor={`${id}-phone`}>{t.phone}{!needPhone && opt('optional')}</label><PhoneInput id={`${id}-phone`} className="input" value={f.phone} onChange={(v) => set('phone', v)} {...inv('phone')} />{err('phone')}
        {askHandle && !other && !f.handle && <button type="button" className="qz-other" onClick={() => { setOther(true); requestAnimationFrame(() => document.getElementById(`${id}-handle`)?.focus()) }}>{t.otherNumber}</button>}</div>}
      {askHandle && (!askPhone || other || f.handle) && <div className="field"><label htmlFor={`${id}-handle`}>{askPhone && f.channel === 'telegram' ? t.handle : t.handleIn(channelName(f.channel as Channel, d.channel))}</label><input id={`${id}-handle`} className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={f.channel === 'telegram' ? '@name' : undefined} maxLength={LIMITS.handle} value={f.handle} onChange={(e) => set('handle', e.target.value)} {...inv('handle')} />{err('handle')}</div>}
    </div>}
  </> : null

  const asking = scene !== 'done' && scene !== 'zone'
  return (
    <div className="card qz" ref={top}>
      <header className="qz-top">
        <div className="bk-who">{view.photo && <img src={`/files/${view.photo}`} alt="" width={52} height={52} />}<div><b>{view.host}</b>{view.role && <span>{view.role}</span>}</div></div>
        {at !== null && n > 1 && scene !== 'done'
          ? <button type="button" className="qz-when" title={t.editTime} onClick={edit} disabled={busy}><Icon name="calendar" /><span>{soon(at)}</span>{' '}<b>{t.change}</b></button>
          : <ul className="qz-facts"><li><Icon name="clock" />{lengthWords(duration, lang)}</li><li><Icon name="video" />{t.video}</li></ul>}
      </header>
      {!view.open ? <div className="empty"><Icon name="calendar" /><h1>{t.closedTitle}</h1><p>{t.closedText}</p></div>
        : !slots.length && looking ? <NoTimes /> : <>
          <div className="qz-bar" role="progressbar" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={n + 1} aria-valuetext={t.step(n + 1, steps.length)} aria-label={view.title}>{steps.map((s, i) => <i key={s} className={scene === 'done' || i < n ? 'is-done' : i === n ? 'is-now' : undefined} />)}</div>
          <Smooth className="qz-in">
            {scene !== 'day' && <h1 className="sr">{view.title}</h1>}
            <form ref={body} className="qz-body" onSubmit={submit} noValidate>
              <div key={scene} className={`scene ${cls}`}>
                {asking && <p className="qz-n">{t.step(steps.indexOf(scene) + 1, steps.length)}</p>}
                {problem && <p className="note note--red" role="alert">{problem}</p>}
                {question}
                {scene === last && <>
                  <label className="hp" aria-hidden="true">Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} /></label>
                  {view.form.consent && <div><label className="check"><input type="checkbox" checked={f.consent} onChange={(e) => set('consent', e.target.checked)} {...inv('consent')} /><span>{t.consent[0]}<a href={view.privacy} target="_blank" rel="noopener">{t.consent[1]}</a>{t.consent[2]}</span></label>{err('consent')}</div>}
                </>}
                {scene === 'zone' && <Zones tz={tz} onPick={(z) => { setTz(z); setDay(null); setStep('day'); if (!embed && step === 'time') history.back(); else show('day') }} onClose={() => show(step)} />}
                {scene === 'done' && result && at !== null && (
                  <div className="qz-done">
                    <span className="my-mark my-mark--green"><Icon name="check" /></span>
                    <h2 tabIndex={-1}>{result.status === 'pending' ? d.my.pending : d.my.confirmed}</h2>
                    <p><WithMail mail={f.email.trim()} text={result.status === 'pending' ? d.my.pendingMail(f.email.trim()) : d.my.confirmedText(f.email.trim())} /></p>
                    <p className="qz-slot"><b>{when(at)}</b><span>{tzWords(tz, lang, new Date(at))}</span></p>
                    <SaveCall save={result.save} embed />
                  </div>
                )}
              </div>
              {asking && (
                <footer className="qz-foot">
                  {n > 0 && <button type="button" className="btn btn--bare qz-back" disabled={busy} onClick={() => back(steps[n - 1])}><Icon name="left" />{d.back}</button>}
                  {n < 2 && zone}
                  {(n > 1 || (step === 'day' ? at !== null && chosen : picked)) && <button className="btn btn--main btn--big qz-next" disabled={busy} data-busy={busy || undefined}>{step !== last ? d.next : busy ? t.submitting : t.send}</button>}
                </footer>
              )}
            </form>
          </Smooth>
        </>}
    </div>
  )
}
