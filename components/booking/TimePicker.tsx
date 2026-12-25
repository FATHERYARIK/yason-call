'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, useLang, useNow, useT } from '@/components/ui'
import { addDays, allZones, cap, city, dateIn, dateWords, gmt, placeless, timeIn, tzWords, wall, weekStart } from '@/lib/time'
import { LANGS } from '@/locales/langs'
import { Smooth, useScene } from './motion'

/** the visitor's own zone, remembered when they pick another; the page's zone until the browser has told it */
export function useZone(fallback: string): [string, (tz: string) => void] {
  const [tz, setTz] = useState(fallback)
  useEffect(() => {
    let own = ''
    try { own = sessionStorage.getItem('tz') || Intl.DateTimeFormat().resolvedOptions().timeZone } catch { /* blocked storage */ }
    if (own) setTz(own)
  }, [])
  return [tz, (v) => { setTz(v); try { sessionStorage.setItem('tz', v) } catch { /* blocked storage */ } }]
}

/** the free times by the visitor's calendar days */
export type Days = Map<string, number[]>
export function useDays(slots: number[], tz: string): Days {
  return useMemo(() => {
    const m: Days = new Map()
    for (const s of slots) { const d = dateIn(new Date(s), tz), l = m.get(d); if (l) l.push(s); else m.set(d, [s]) }
    return m
  }, [slots, tz])
}

const WEEKS = 5
const WEEK = '2024-01-03' // any week, for the names of its days

/**
 * The days, week after week from the first free one, whatever the month: at the end of a month nobody has to turn a page
 * to see tomorrow. Turning is needed only when the calendar is open for longer than five weeks.
 */
export function DayGrid({ days, tz, value, onPick }: { days: Days; tz: string; value: string | null; onPick: (d: string) => void }) {
  const t = useT().book, lang = useLang(), dates = [...days.keys()], first = weekStart(dates[0]), last = dates[dates.length - 1]
  const total = Math.round((Date.parse(weekStart(last)) - Date.parse(first)) / 6048e5) + 1, end = Math.max(0, total - WEEKS)
  const [from, setFrom] = useState(() => (value ? Math.min(end, Math.max(0, Math.floor((Date.parse(value) - Date.parse(first)) / 6048e5) - 1)) : 0))
  const at = Math.min(from, end), start = addDays(first, at * 7), rows = Math.min(total, WEEKS), today = dateIn(new Date(), tz)
  const shown = [dates.find((d) => d >= start) ?? start, addDays(start, rows * 7 - 1)], months = [shown[0], shown[1] > last ? last : shown[1]]
  const sameYear = months[0].slice(0, 4) === months[1].slice(0, 4)
  const title = months[0].slice(0, 7) === months[1].slice(0, 7) ? cap(dateWords(months[0], lang, { month: 'long', year: 'numeric' }))
    : `${cap(dateWords(months[0], lang, { month: 'long', ...(sameYear ? {} : { year: 'numeric' }) }))} – ${dateWords(months[1], lang, { month: 'long', year: 'numeric' })}`
  return (
    <div>
      <div className="sp-month">
        <b aria-live="polite">{title}</b>
        {end > 0 && <>
          <button type="button" className="btn btn--bare btn--icon" aria-label={t.prevMonth} disabled={!at} onClick={() => setFrom(Math.max(0, at - WEEKS + 1))}><Icon name="left" /></button>
          <button type="button" className="btn btn--bare btn--icon" aria-label={t.nextMonth} disabled={at >= end} onClick={() => setFrom(Math.min(end, at + WEEKS - 1))}><Icon name="right" /></button>
        </>}
      </div>
      <table className="sp-grid" aria-label={t.pickDay}>
        <thead><tr>{Array.from({ length: 7 }, (_, i) => <th key={i} scope="col" abbr={dateWords(addDays(weekStart(WEEK), i), lang, { weekday: 'long' })}>{dateWords(addDays(weekStart(WEEK), i), lang, { weekday: 'short' })}</th>)}</tr></thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>{Array.from({ length: 7 }, (_, i) => {
              const d = addDays(start, r * 7 + i), n = days.get(d)?.length ?? 0, cls = `sp-day${n ? ' is-free' : ''}${d === today ? ' is-today' : ''}`
              const word = <>{Number(d.slice(8))}{d.slice(8) === '01' && <small>{dateWords(d, lang, { month: 'short' }).replace('.', '')}</small>}</>
              return <td key={i}>{n
                ? <button type="button" className={cls} aria-pressed={d === value} aria-label={`${dateWords(d, lang)}, ${t.free(n)}`} onClick={() => onPick(d)}>{word}</button>
                : <span className={cls}>{word}</span>}</td>
            })}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** The times of one day, all in sight: no list to scroll, parts of the day as signposts. */
export function TimeGrid({ times, tz, value, onPick }: { times: number[]; tz: string; value: number | null; onPick: (at: number) => void }) {
  const t = useT().book, part = (at: number) => { const h = wall(new Date(at), tz).h; return h < 6 ? t.night : h < 12 ? t.morning : h < 18 ? t.noon : t.evening }
  const groups = [...new Set(times.map(part))]
  return groups.map((g) => (
    <div key={g} className="sp-part" role="group" aria-label={`${t.timesFor}, ${g}`}>
      {groups.length > 1 && <p aria-hidden="true">{g}</p>}
      <div className="sp-list">{times.filter((x) => part(x) === g).map((x) => <button key={x} type="button" className="sp-time" aria-pressed={x === value} onClick={() => onPick(x)}>{timeIn(new Date(x), tz)}</button>)}</div>
    </div>
  ))
}

export function ZoneButton({ tz, at, onClick }: { tz: string; at?: number | null; onClick: () => void }) {
  const t = useT().book, lang = useLang(), word = tzWords(tz, lang, at ? new Date(at) : undefined)
  return <button type="button" className="zone" aria-label={`${t.zone}: ${word}. ${t.change}`} onClick={onClick}><Icon name="globe" /><span>{word}</span><Icon name="down" /></button>
}

export const NoTimes = () => { const t = useT().book; return <div className="empty"><Icon name="calendar" /><h2>{t.noneSoon}</h2><p>{t.noneText}</p></div> }

/** A day, then its times: for moving a call. Without onTz the zone is a given one. */
export function TimePicker({ slots, tz, onTz, value, onPick }: { slots: number[]; tz: string; onTz?: (tz: string) => void; value: number | null; onPick: (at: number) => void }) {
  const t = useT().book, lang = useLang(), days = useDays(slots, tz), [day, setDay] = useState<string | null>(null), back = useRef<'day' | 'time'>('day')
  const { scene, cls, show } = useScene<'day' | 'time' | 'zone'>('day', (s) => ({ day: 0, time: 1, zone: 2 })[s])
  if (!slots.length) return <NoTimes />
  const chosen = day && days.has(day) ? day : null, view = scene === 'time' && !chosen ? 'day' : scene
  const zone = onTz && <ZoneButton tz={tz} at={value} onClick={() => { back.current = view === 'time' ? 'time' : 'day'; show('zone') }} />
  return (
    <Smooth>
      <div key={view} className={`scene ${cls}`}>
        {view === 'zone' ? <Zones tz={tz} onPick={(z) => { onTz!(z); show(back.current) }} onClose={() => show(back.current)} />
          : view === 'time' ? <>
            <div className="sp-head"><button type="button" className="btn btn--bare btn--icon" aria-label={t.pickDay} onClick={() => show('day')}><Icon name="left" /></button><h3>{cap(dateWords(chosen!, lang))}</h3></div>
            <TimeGrid times={days.get(chosen!)!} tz={tz} value={value} onPick={onPick} />{zone}
          </> : <><DayGrid days={days} tz={tz} value={value ? dateIn(new Date(value), tz) : chosen} onPick={(d) => { setDay(d); show('time') }} />{zone}</>}
      </div>
    </Smooth>
  )
}

export function Zones({ tz, onPick, onClose, bare }: { tz: string; onPick: (tz: string) => void; onClose: () => void; bare?: boolean }) {
  const d = useT(), t = d.book, lang = useLang(), now = useNow(30), [q, setQ] = useState(''), field = useRef<HTMLInputElement>(null)
  // with a mouse the cursor is there at once; on a phone the keyboard would cover the list
  useEffect(() => { if (matchMedia('(hover: hover) and (pointer: fine)').matches) field.current?.focus({ preventScroll: true }) }, [])
  const all = useMemo(() => allZones(lang).map((z) => ({ z, name: city(z, lang), find: `${LANGS.map((l) => city(z, l)).join(' ')} ${z}`.toLowerCase().replace(/_/g, ' ') })), [lang])
  const words = q.trim().toLowerCase(), found = all.filter((x) => !words || x.find.includes(words) || (now && gmt(new Date(now), x.z).toLowerCase().includes(words.replace('-', '−')))).slice(0, words ? 60 : 40)
  const own = { z: tz, name: placeless(tz) ? gmt(new Date(now ?? 0), tz) : city(tz, lang), find: '' }
  const list = words ? found : [own, ...found.filter((x) => x.z !== tz)]
  return (
    <div>
      {!bare && <div className="bk-head"><h2>{t.zone}</h2><button type="button" className="btn btn--bare btn--icon" aria-label={d.close} onClick={onClose}><Icon name="close" /></button></div>}
      <input ref={field} className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (words && list[0]) onPick(list[0].z) } }} placeholder={t.zoneSearch} aria-label={t.zoneSearch} style={{ margin: bare ? '0 0 12px' : '12px 0' }} autoComplete="off" />
      <div className="zones">
        {list.map((x) => <button key={x.z} type="button" aria-current={x.z === tz || undefined} onClick={() => onPick(x.z)}>{x.name}<span>{now ? `${timeIn(new Date(now), x.z)}, ${gmt(new Date(now), x.z)}` : ''}</span></button>)}
        {!list.length && <p className="hint" style={{ padding: 12 }}>{t.zoneNone}</p>}
      </div>
    </div>
  )
}
