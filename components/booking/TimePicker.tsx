'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, useLang, useNow, useT } from '@/components/ui'
import { addDays, allZones, cap, city, dateIn, dateWords, gmt, timeIn, tzWords, weekday } from '@/lib/time'

/** the visitor's own zone, remembered when they pick another; the page's zone until the browser has told it */
export function useZone(fallback: string): [string, (tz: string) => void, boolean] {
  const [tz, setTz] = useState(fallback), [known, setKnown] = useState(false)
  useEffect(() => {
    let own = ''
    try { own = sessionStorage.getItem('tz') || Intl.DateTimeFormat().resolvedOptions().timeZone } catch { /* blocked storage */ }
    if (own) setTz(own)
    setKnown(true)
  }, [])
  return [tz, (v) => { setTz(v); try { sessionStorage.setItem('tz', v) } catch { /* blocked storage */ } }, known]
}

const monthOf = (date: string) => date.slice(0, 7)
const shift = (month: string, n: number) => { const [y, m] = month.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1)); return t.toISOString().slice(0, 7) }

export function TimePicker({ slots, tz, onTz, value, onPick }: { slots: number[]; tz: string; onTz: (tz: string) => void; value: number | null; onPick: (at: number) => void }) {
  const t = useT().book, lang = useLang()
  const days = useMemo(() => {
    const m = new Map<string, number[]>()
    for (const s of slots) { const d = dateIn(new Date(s), tz); m.set(d, [...(m.get(d) ?? []), s]) }
    return m
  }, [slots, tz])
  const dates = [...days.keys()], first = dates[0], last = dates[dates.length - 1]
  const [picked, setPicked] = useState<string | null>(null), [month, setMonth] = useState<string | null>(null), [zones, setZones] = useState(false)
  const times = useRef<HTMLDivElement>(null)
  const day = picked && days.has(picked) ? picked : value && days.has(dateIn(new Date(value), tz)) ? dateIn(new Date(value), tz) : first
  if (zones) return <Zones tz={tz} onPick={(z) => { onTz(z); setZones(false) }} onClose={() => setZones(false)} />
  if (!first) return <div className="empty"><Icon name="calendar" /><h2>{t.noneSoon}</h2><p>{t.noneText}</p></div>

  const shown = month && month >= monthOf(first) && month <= monthOf(last) ? month : monthOf(day)
  const start = `${shown}-01`, lead = weekday(start) - 1, count = Number(addDays(`${shift(shown, 1)}-01`, -1).slice(8))
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${shown}-${String(i + 1).padStart(2, '0')}`)] as (string | null)[]
  while (cells.length % 7) cells.push(null)
  const today = dateIn(new Date(), tz)
  // weeks that are over only push the times further down
  while (cells.length > 7 && cells.slice(0, 7).every((d) => !d || d < today) && !cells.slice(0, 7).some((d) => d && days.has(d))) cells.splice(0, 7)
  const pickDay = (d: string) => {
    setPicked(d); setMonth(monthOf(d))
    // on a phone the times are under the calendar: bring them into view
    requestAnimationFrame(() => { const r = times.current?.getBoundingClientRect(); if (r && r.top > innerHeight - 160) times.current!.scrollIntoView({ block: 'center', behavior: 'smooth' }) })
  }
  return (
    <>
      <div className="sp">
        <div>
          <div className="sp-month">
            <b aria-live="polite">{cap(dateWords(start, lang, { month: 'long', year: 'numeric' }))}</b>
            <button type="button" className="btn btn--bare btn--icon" aria-label={t.prevMonth} disabled={shown <= monthOf(first)} onClick={() => setMonth(shift(shown, -1))}><Icon name="left" /></button>
            <button type="button" className="btn btn--bare btn--icon" aria-label={t.nextMonth} disabled={shown >= monthOf(last)} onClick={() => setMonth(shift(shown, 1))}><Icon name="right" /></button>
          </div>
          <table className="sp-grid" aria-label={t.pickDay}>
            <thead><tr>{Array.from({ length: 7 }, (_, i) => <th key={i} scope="col" abbr={dateWords(addDays('2024-01-01', i), lang, { weekday: 'long' })}>{dateWords(addDays('2024-01-01', i), lang, { weekday: 'short' })}</th>)}</tr></thead>
            <tbody>
              {Array.from({ length: cells.length / 7 }, (_, r) => (
                <tr key={r}>{cells.slice(r * 7, r * 7 + 7).map((d, i) => {
                  if (!d) return <td key={i} />
                  const n = days.get(d)?.length ?? 0, cls = `sp-day${n ? ' is-free' : ''}${d === today ? ' is-today' : ''}`
                  return <td key={i}>{n
                    ? <button type="button" className={cls} aria-pressed={d === day} aria-label={`${dateWords(d, lang)}, ${t.free(n)}`} onClick={() => pickDay(d)}>{Number(d.slice(8))}</button>
                    : <span className={cls}>{Number(d.slice(8))}</span>}</td>
                })}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="sp-times" ref={times}>
          <h2 aria-live="polite">{cap(dateWords(day, lang))}</h2>
          <div className="sp-list" role="group" aria-label={t.timesFor}>
            {days.get(day)!.map((at) => <button key={at} type="button" className="sp-time" aria-pressed={at === value} onClick={() => onPick(at)}>{timeIn(new Date(at), tz)}</button>)}
          </div>
        </div>
      </div>
      <button type="button" className="zone" onClick={() => setZones(true)}><Icon name="globe" /><span>{t.zone}: <b>{tzWords(tz, lang)}</b></span></button>
    </>
  )
}

export function Zones({ tz, onPick, onClose, bare }: { tz: string; onPick: (tz: string) => void; onClose: () => void; bare?: boolean }) {
  const d = useT(), t = d.book, lang = useLang(), now = useNow(30), [q, setQ] = useState('')
  const all = useMemo(() => allZones().map((z) => ({ z, name: city(z, lang), find: `${city(z, 'ru')} ${city(z, 'en')} ${z}`.toLowerCase().replace(/_/g, ' ') })), [lang])
  const words = q.trim().toLowerCase(), found = all.filter((x) => !words || x.find.includes(words) || (now && gmt(new Date(now), x.z).toLowerCase().includes(words))).slice(0, words ? 60 : 40)
  const list = !words && !found.some((x) => x.z === tz) ? [{ z: tz, name: city(tz, lang), find: '' }, ...found] : found
  return (
    <div>
      {!bare && <div className="bk-head"><h2>{t.zone}</h2><button type="button" className="btn btn--bare btn--icon" aria-label={d.close} onClick={onClose}><Icon name="close" /></button></div>}
      <input className="input" type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.zoneSearch} aria-label={t.zoneSearch} style={{ margin: bare ? '0 0 12px' : '12px 0' }} autoComplete="off" />
      <div className="zones">
        {list.map((x) => <button key={x.z} type="button" aria-current={x.z === tz || undefined} onClick={() => onPick(x.z)}>{x.name}<span>{now ? `${timeIn(new Date(now), x.z)}, ${gmt(new Date(now), x.z)}` : ''}</span></button>)}
        {!list.length && <p className="hint" style={{ padding: 12 }}>{t.zoneNone}</p>}
      </div>
    </div>
  )
}
