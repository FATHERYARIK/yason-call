'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, useTransition } from 'react'
import { Icon, post, toast, useLang, useT } from '@/components/ui'
import { addDays, cap, dateWords, weekday } from '@/lib/time'
import type { ErrorCode, Result } from '@/lib/types'
import { adminDict } from '@/locales/admin'

export const useA = () => adminDict[useLang()]

/** With the shared sign-in the way out leads through the other site, which ends its own session too. */
export async function signOut(everywhere = false) {
  const r = await post<{ to: string }>('/api/auth', { action: 'logout', everywhere })
  location.href = r.ok ? r.data.to : '/login'
}

/** An action of the owner: sends it, says how it went, asks the server for the fresh page. */
export function useAct() {
  const d = useT(), router = useRouter(), [busy, setBusy] = useState(''), [, start] = useTransition()
  const act = useCallback(async <T = null,>(action: string, data: object, o: { ok?: string; quiet?: ErrorCode[]; key?: string } = {}): Promise<Result<T>> => {
    setBusy(o.key ?? action)
    const r = await post<T>(`/api/admin/${action}`, data)
    setBusy('')
    if (r.ok) { if (o.ok) toast(o.ok); start(() => router.refresh()) }
    else if (r.error === 'auth') location.reload()
    else if (!o.quiet?.includes(r.error)) toast(d.errors[r.error], true)
    return r
  }, [d, router])
  return { act, busy }
}

/** the page keeps itself fresh while it is looked at */
export function Refresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter()
  useEffect(() => {
    const go = () => { if (document.visibilityState === 'visible') router.refresh() }
    const t = setInterval(go, seconds * 1000)
    document.addEventListener('visibilitychange', go)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', go) }
  }, [router, seconds])
  return null
}

/** One section of the settings in a form: what is typed, whether it differs from what is stored, save and undo. */
export function useSection<T extends object>(section: string, stored: T, clean: (v: T) => object = (v) => v, read: (v: T) => T = (v) => v) {
  const a = useA(), { act, busy } = useAct(), key = JSON.stringify(stored)
  const [v, setV] = useState(stored), [base, setBase] = useState(key)
  // after saving the server sends the tidied values: they become the new start
  if (key !== base) { setBase(key); setV(stored) }
  const dirty = JSON.stringify(v) !== key
  useEffect(() => {
    if (!dirty) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    // links inside the admin change the page without leaving it, so the browser does not ask by itself
    const link = (e: MouseEvent) => {
      const to = (e.target as Element).closest?.('a[href]')
      if (!to || to.getAttribute('target') || e.ctrlKey || e.metaKey || e.shiftKey || window.confirm(a.leave)) return
      e.preventDefault(); e.stopPropagation()
    }
    window.addEventListener('beforeunload', ask)
    window.addEventListener('click', link, true)
    return () => { window.removeEventListener('beforeunload', ask); window.removeEventListener('click', link, true) }
  }, [dirty, a.leave])
  const save = async (quiet?: ErrorCode[]) => {
    const r = await act<T | null>('settings', { section, value: clean(v) }, { ok: a.saved, quiet })
    if (r.ok && r.data) setV(read(r.data))
    return r
  }
  return { v, setV, set: (p: Partial<T>) => setV((x) => ({ ...x, ...p })), dirty, busy: !!busy, save, undo: () => setV(stored) }
}
export function SaveBar({ s, disabled }: { s: { dirty: boolean; busy: boolean; save: () => void; undo: () => void }; disabled?: boolean }) {
  const a = useA()
  if (!s.dirty) return null
  return <div className="savebar" role="region" aria-label={a.unsaved}><span>{a.unsaved}</span><button type="button" className="btn btn--bare" disabled={s.busy} onClick={s.undo}>{a.undo}</button><button type="button" className="btn btn--main" disabled={s.busy || disabled} data-busy={s.busy || undefined} onClick={() => s.save()}>{s.busy ? a.saving : a.save}</button></div>
}

/** A month to pick a date from. */
export function DatePick({ value, onPick, min, marked }: { value: string | null; onPick: (d: string) => void; min: string; marked?: Set<string> }) {
  const t = useT().book, lang = useLang(), [month, setMonth] = useState((value ?? min).slice(0, 7))
  const shift = (n: number) => { const [y, m] = month.split('-').map(Number); setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)) }
  const start = `${month}-01`, from = addDays(start, 1 - weekday(start))
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i)), rows = days[35].slice(0, 7) === month ? 6 : 5
  return (
    <div className="datepick">
      <div className="sp-month"><b aria-live="polite">{cap(dateWords(start, lang, { month: 'long', year: 'numeric' }))}</b>
        <button type="button" className="btn btn--bare btn--icon" aria-label={t.prevMonth} disabled={month <= min.slice(0, 7)} onClick={() => shift(-1)}><Icon name="left" /></button>
        <button type="button" className="btn btn--bare btn--icon" aria-label={t.nextMonth} onClick={() => shift(1)}><Icon name="right" /></button></div>
      <div className="datepick-grid">
        {days.slice(0, 7).map((d) => <span key={d} className="datepick-wd">{dateWords(d, lang, { weekday: 'short' })}</span>)}
        {days.slice(0, rows * 7).map((d) => <button key={d} type="button" className={`sp-day is-free${marked?.has(d) ? ' is-today' : ''}`} hidden={d.slice(0, 7) !== month} disabled={d < min} aria-pressed={d === value} aria-label={dateWords(d, lang)} onClick={() => onPick(d)} style={d.slice(8) === '01' ? { gridColumnStart: weekday(d) } : undefined}>{Number(d.slice(8))}</button>)}
      </div>
    </div>
  )
}
