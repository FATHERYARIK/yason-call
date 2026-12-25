'use client'

import { useState } from 'react'
import { Zones } from '@/components/booking/TimePicker'
import { Dialog, Icon, Select, Switch, useLang } from '@/components/ui'
import type { Weekly, Window } from '@/lib/slots'
import { addDays, cap, clock, dateWords, lengthWords, toMin, toTime, tzWords, weekOrder } from '@/lib/time'
import type { Settings } from '@/lib/types'
import { DatePick, SaveBar, useA, useAct, useSection } from './kit'

const TIMES = Array.from({ length: 97 }, (_, i) => toTime(i * 15))
const good = (w: Window[]) => w.every(([a, b]) => toMin(b) > toMin(a))
/** the next stretch after the last one of the day */
const nextWindow = (w: Window[]): Window => { const end = w.length ? toMin(w[w.length - 1][1]) : 9 * 60; return w.length ? [toTime(Math.min(23 * 60, end + 60)), toTime(Math.min(24 * 60, end + 180))] : ['10:00', '18:00'] }

function Windows({ value, onChange }: { value: Window[]; onChange: (w: Window[]) => void }) {
  const t = useA().schedule, put = (i: number, k: 0 | 1, v: string) => onChange(value.map((w, n) => (n === i ? ((k ? [w[0], v] : [v, w[1]]) as Window) : w)))
  return (
    <div className="wins">
      {value.map((w, i) => (
        <div key={i} className="win">
          <Select label={t.from} value={w[0]} options={TIMES.slice(0, 96).map((x) => ({ value: x, label: clock(x) }))} onChange={(v) => put(i, 0, v)} />
          <span aria-hidden="true">–</span>
          <Select label={t.to} value={w[1]} options={TIMES.slice(1).map((x) => ({ value: x, label: clock(x) }))} onChange={(v) => put(i, 1, v)} />
          <button type="button" className="btn btn--bare btn--icon" aria-label={t.removeWindow} title={t.removeWindow} onClick={() => onChange(value.filter((_, n) => n !== i))}><Icon name="close" /></button>
          {toMin(w[1]) <= toMin(w[0]) && <p className="err">{t.bad}</p>}
        </div>
      ))}
    </div>
  )
}

export function Schedule({ stored, days, today, free }: { stored: Settings['schedule']; days: { date: string; windows: Window[] }[]; today: string; free: number }) {
  const a = useA(), t = a.schedule, lang = useLang(), s = useSection('schedule', stored), { v, set } = s
  const [zone, setZone] = useState(false), [date, setDate] = useState<{ date: string; windows: Window[] } | 'new' | null>(null)
  const day = (d: number, w: Window[]) => set({ weekly: { ...v.weekly, [d]: w } as Weekly })
  const valid = Object.values(v.weekly).every(good)
  const pick = <K extends 'step' | 'buffer' | 'notice' | 'horizon' | 'perDay'>(k: K, label: string, options: number[], word: (n: number) => string) => (
    <div className="field"><span className="label">{label}</span><Select label={label} value={v[k] as number} options={[...new Set([...options, v[k] as number])].sort((x, y) => x - y).map((n) => ({ value: n, label: word(n) }))} onChange={(n) => set({ [k]: n } as Partial<Settings['schedule']>)} /></div>
  )
  return (
    <>
      <section className="card pad"><Switch label={t.open} hint={t.openHint} checked={v.open} onChange={(open) => set({ open })} />{stored.open && !s.dirty && <p className={`note${free ? '' : ' note--amber'}`}>{free ? t.free(free) : t.freeNone}</p>}</section>

      <section className="card pad">
        <h2>{t.week}</h2>
        <div className="field"><span className="label">{t.tz}</span><button type="button" className="sel-btn" onClick={() => setZone(true)}><span>{tzWords(v.tz, lang)}</span><Icon name="down" /></button><p className="hint">{t.tzHint}</p></div>
        <ul className="week">{weekOrder().map((d) => {
          const w = v.weekly[d] ?? [], name = cap(dateWords(addDays('2024-01-01', d - 1), lang, { weekday: 'long' }))
          return (
            <li key={d}>
              <label className="week-day"><input type="checkbox" role="switch" checked={!!w.length} onChange={(e) => day(d, e.target.checked ? [nextWindow([])] : [])} /><span>{name}</span></label>
              {w.length ? <Windows value={w} onChange={(x) => day(d, x)} /> : <p className="muted week-off">{t.dayOff}</p>}
              <div className="week-acts">{!!w.length && w.length < 6 && toMin(w[w.length - 1][1]) < 23 * 60 && <button type="button" className="btn btn--bare btn--small" onClick={() => day(d, [...w, nextWindow(w)])}><Icon name="plus" />{t.addWindow}</button>}
                {d === 1 && !!w.length && <button type="button" className="btn btn--bare btn--small" onClick={() => set({ weekly: { ...v.weekly, 1: w, 2: w, 3: w, 4: w, 5: w } })}><Icon name="copy" />{t.copy}</button>}</div>
            </li>
          )
        })}</ul>
      </section>

      <section className="card pad">
        <div className="pad-head"><div><h2>{t.dates}</h2><p className="hint">{t.datesHint}</p></div><button type="button" className="btn btn--small" onClick={() => setDate('new')}><Icon name="plus" />{t.addDate}</button></div>
        {days.length ? <ul className="dates">{days.map((d) => <li key={d.date}><button type="button" onClick={() => setDate(d)}><b>{cap(dateWords(d.date, lang))}</b><span>{d.windows.length ? d.windows.map((w) => w.map(clock).join('–')).join(', ') : t.dayOff}</span></button></li>)}</ul> : <p className="hint">{t.noDates}</p>}
      </section>

      <section className="card pad">
        <h2>{t.rules}</h2>
        <fieldset className="field"><legend className="label" style={{ marginBottom: 8 }}>{t.durations}<small>{t.durationsHint}</small></legend><div className="chips">{[...new Set([15, 30, 45, 60, 90, ...v.durations])].sort((x, y) => x - y).map((n) => <label key={n} className="chip"><input type="checkbox" checked={v.durations.includes(n)} onChange={(e) => { const l = e.target.checked ? [...v.durations, n].sort((x, y) => x - y) : v.durations.filter((x) => x !== n); if (l.length && l.length <= 4) set({ durations: l }) }} />{lengthWords(n, lang)}</label>)}</div></fieldset>
        <div className="two">
          {pick('step', t.step, [10, 15, 20, 30, 45, 60], (n) => lengthWords(n, lang))}
          {pick('buffer', t.buffer, [0, 5, 10, 15, 30, 45, 60], (n) => (n ? lengthWords(n, lang) : t.none))}
          {pick('notice', t.notice, [0, 1, 2, 4, 8, 12, 24, 48, 72, 168], t.noticeH)}
          {pick('horizon', t.horizon, [7, 14, 21, 30, 45, 60, 90, 180], t.horizonD)}
          {pick('perDay', t.perDay, [0, 1, 2, 3, 4, 5, 6, 8, 10], (n) => (n ? String(n) : t.noLimit))}
        </div>
        <fieldset className="field"><legend className="label" style={{ marginBottom: 8 }}>{t.confirm}</legend><div className="radios">{([['auto', t.auto, t.autoHint], ['manual', t.manual, t.manualHint]] as const).map(([k, label, hint]) => <label key={k} className="radio"><input type="radio" name="confirm" checked={v.confirm === k} onChange={() => set({ confirm: k })} /><span><b>{label}</b><small>{hint}</small></span></label>)}</div></fieldset>
      </section>
      <SaveBar s={s} disabled={!valid} />
      {zone && <Dialog title={t.tz} onClose={() => setZone(false)}><Zones bare tz={v.tz} onPick={(tz) => { set({ tz }); setZone(false) }} onClose={() => setZone(false)} /></Dialog>}
      {date && <DateDialog start={date === 'new' ? null : date} taken={new Set(days.map((d) => d.date))} today={today} onClose={() => setDate(null)} />}
    </>
  )
}

function DateDialog({ start, taken, today, onClose }: { start: { date: string; windows: Window[] } | null; taken: Set<string>; today: string; onClose: () => void }) {
  const a = useA(), t = a.schedule, lang = useLang(), { act, busy } = useAct(), [date, setDate] = useState(start?.date ?? null), [w, setW] = useState<Window[]>(start?.windows ?? [])
  const save = async (windows: Window[] | null) => { if ((await act('day', { date, windows }, { ok: windows ? a.saved : a.card.deleted })).ok) onClose() }
  return (
    <Dialog title={start ? cap(dateWords(start.date, lang)) : t.dateTitle} onClose={onClose} foot={<>{start && <button type="button" className="btn btn--bare btn--red" disabled={!!busy} onClick={() => save(null)}>{a.del}</button>}<button type="button" className="btn btn--main" disabled={!date || !!busy || !good(w)} data-busy={busy || undefined} onClick={() => save(w)}>{a.save}</button></>}>
      {!start && <DatePick value={date} min={today} onPick={setDate} marked={taken} />}
      <div className="seg" role="group" style={{ alignSelf: 'start' }}><button type="button" aria-pressed={!w.length} onClick={() => setW([])}>{t.dateOff}</button><button type="button" aria-pressed={!!w.length} onClick={() => { if (!w.length) setW([nextWindow([])]) }}>{t.dateOwn}</button></div>
      {!!w.length && <><Windows value={w} onChange={setW} />{w.length < 6 && toMin(w[w.length - 1][1]) < 23 * 60 && <button type="button" className="btn btn--small" style={{ alignSelf: 'start' }} onClick={() => setW([...w, nextWindow(w)])}><Icon name="plus" />{t.addWindow}</button>}</>}
    </Dialog>
  )
}
