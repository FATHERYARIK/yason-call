'use client'

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { publicDict } from '@/locales/public'
import { setFormats, type Formats, type Lang } from '@/lib/time'
import { langCookie } from '@/lib/lang'
import type { ThemeChoice } from '@/lib/types'
import { Icon } from './icons'
export { Icon }
export type { IconName } from './icons'

// ── language ──
const LangCtx = createContext<Lang>('en')
export function LangProvider({ lang, formats, children }: { lang: Lang; formats: Formats; children: React.ReactNode }) {
  setFormats(formats) // while drawing, so that everything below is already written this way
  return <LangCtx.Provider value={lang}>{children}</LangCtx.Provider>
}
export const useLang = () => useContext(LangCtx)
export const useT = () => publicDict[useLang()]

const remember = (k: string, v: string) => { document.cookie = `${k}=${v}; path=/; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}` }

export function LangSwitch({ langs }: { langs: Lang[] }) {
  const lang = useLang()
  if (langs.length < 2) return null
  const go = (l: Lang) => { remember(langCookie(location.pathname), l); const u = new URL(location.href); u.searchParams.delete('lang'); location.replace(u) }
  // four and more do not fit next to a logo on a phone
  if (langs.length > 3) return <Select label={publicDict[lang].language} value={lang} options={langs.map((l) => ({ value: l, label: publicDict[l].langName }))} onChange={go} />
  return (
    <div className="seg" role="group" aria-label={publicDict[lang].language}>
      {langs.map((l) => <button key={l} type="button" lang={l} aria-pressed={l === lang} aria-label={`${l.toUpperCase()}, ${publicDict[l].langName}`} onClick={() => l !== lang && go(l)}>{l.toUpperCase()}</button>)}
    </div>
  )
}

/** Light, dark or as on the device. The choice is a cookie, so the next page comes from the server already in it. */
export function ThemeSwitch({ theme }: { theme: ThemeChoice }) {
  const t = useT().theme
  const [now, setNow] = useState(theme)
  const pick = (v: ThemeChoice) => { setNow(v); document.documentElement.dataset.theme = v; remember('theme', v) }
  const all: [ThemeChoice, 'device' | 'sun' | 'moon'][] = [['auto', 'device'], ['light', 'sun'], ['dark', 'moon']]
  return (
    <div className="seg seg--theme" role="group" aria-label={t.label}>
      {all.map(([v, icon]) => <button key={v} type="button" aria-pressed={now === v} aria-label={t[v]} title={t[v]} onClick={() => pick(v)}><Icon name={icon} /></button>)}
    </div>
  )
}

// ── dialog: the browser's own, so focus, Escape and the page behind are taken care of ──
export function Dialog({ title, onClose, children, foot, wide }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), t = useT(), id = useId()
  // a layout effect: its end comes while the dialog is still in the page, so the browser gives the focus back to the button
  useLayoutEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    const was = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = was; d.close() }
  }, [])
  return (
    <dialog ref={ref} className={`dlg${wide ? ' dlg--wide' : ''}`} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg-head"><h2 id={id}>{title}</h2><button type="button" className="btn btn--bare btn--icon" aria-label={t.close} onClick={onClose}><Icon name="close" /></button></div>
      <div className="dlg-body">{children}</div>
      {foot && <div className="dlg-foot">{foot}</div>}
    </dialog>
  )
}

// ── a short message at the bottom ──
export function toast(text: string, bad = false) { window.dispatchEvent(new CustomEvent('app-toast', { detail: { text, bad } })) }
export function Toasts() {
  const [list, setList] = useState<{ id: number; text: string; bad: boolean }[]>([])
  useEffect(() => {
    let n = 0
    const on = (e: Event) => { const x = { id: ++n, ...(e as CustomEvent).detail }; setList((l) => [...l.slice(-2), x]); setTimeout(() => setList((l) => l.filter((y) => y.id !== x.id)), x.bad ? 6000 : 3000) }
    window.addEventListener('app-toast', on)
    return () => window.removeEventListener('app-toast', on)
  }, [])
  return <div className="toasts" role="status" aria-live="polite">{list.map((x) => <div key={x.id} className={`toast${x.bad ? ' toast--err' : ''}`}>{x.text}</div>)}</div>
}

export function CopyButton({ text, label, className = 'btn' }: { text: string; label?: string; className?: string }) {
  const t = useT(), [ok, setOk] = useState(false)
  const copy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget
    try { await navigator.clipboard.writeText(text) } catch {
      // a frame without the right to the clipboard, a page without HTTPS: the old way, through a selected field next to the button
      const f = document.createElement('textarea')
      f.value = text; f.readOnly = true; f.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'
      btn.after(f); f.select()
      const done = document.execCommand('copy')
      f.remove(); btn.focus({ preventScroll: true })
      if (!done) return
    }
    setOk(true); setTimeout(() => setOk(false), 2000)
  }
  return <button type="button" className={className} onClick={copy}><Icon name={ok ? 'check' : 'copy'} /><span aria-live="polite">{ok ? t.copied : label ?? t.copy}</span></button>
}

export function Switch({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="switch"><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>
}

/** A sentence with an address in it: the address is not torn at a hyphen while it fits. */
export function WithMail({ text, mail }: { text: string; mail: string }) {
  const i = mail ? text.indexOf(mail) : -1, rest = text.slice(i + mail.length), dot = /^[.,]/.exec(rest)?.[0] ?? ''
  return i < 0 ? <>{text}</> : <>{text.slice(0, i)}<span className="mail">{mail}{dot}</span>{rest.slice(dot.length)}</>
}

/** A drop-down that looks the same everywhere and works from the keyboard like a native one. */
export function Select<T extends string | number>({ value, options, onChange, label, id }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string; id?: string }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(0), [place, setPlace] = useState<React.CSSProperties>()
  const root = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null), btn = useRef<HTMLButtonElement>(null), uid = useId()
  const now = options.find((o) => o.value === value)
  const show = () => { setAt(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true) }
  const pick = (i: number) => { onChange(options[i].value); setOpen(false); btn.current?.focus() }
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])
  // to the side with more room, and never past the edge of the dialog it is in: what sticks out there cannot be seen
  useLayoutEffect(() => {
    if (!open) return
    const b = btn.current!.getBoundingClientRect(), box = root.current!.closest('.dlg-body')?.getBoundingClientRect(), under = Math.min(innerHeight, box?.bottom ?? innerHeight) - b.bottom - 12, over = b.top - Math.max(0, box?.top ?? 0) - 12, need = Math.min(300, list.current!.scrollHeight + 2), up = under < need && over > under
    setPlace({ maxHeight: Math.max(96, Math.min(300, up ? over : under)), ...(up && { top: 'auto', bottom: 'calc(100% + 6px)' }) })
    return () => setPlace(undefined)
  }, [open])
  useEffect(() => { if (place) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }) }, [at, place]) // not before it has its place, or the dialog itself would be scrolled
  const key = (e: React.KeyboardEvent) => {
    const k = e.key
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(k)) { e.preventDefault(); show() } return }
    if (k === 'Tab') return setOpen(false)
    if (k.length > 1 || k === ' ') { if (['Escape', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(k)) { e.preventDefault(); e.stopPropagation() } }
    if (k === 'Escape') setOpen(false)
    else if (k === 'ArrowDown') setAt((i) => Math.min(options.length - 1, i + 1))
    else if (k === 'ArrowUp') setAt((i) => Math.max(0, i - 1))
    else if (k === 'Home') setAt(0)
    else if (k === 'End') setAt(options.length - 1)
    else if (k === 'Enter' || k === ' ') pick(at)
    else if (k.length === 1) { const i = options.findIndex((o) => o.label.toLowerCase().startsWith(k.toLowerCase())); if (i >= 0) setAt(i) }
  }
  return (
    <div className="sel" ref={root}>
      <button ref={btn} id={id} type="button" className="sel-btn" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={uid} aria-label={label ? `${label}: ${now?.label ?? ''}` : undefined} aria-activedescendant={open ? `${uid}-${at}` : undefined} onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span>{now?.label ?? String(value)}</span><Icon name="down" />
      </button>
      {open && <ul ref={list} id={uid} className="sel-list" role="listbox" style={place}>{options.map((o, i) => <li key={o.value} id={`${uid}-${i}`} role="option" aria-selected={o.value === value} className={i === at ? 'is-active' : undefined} onPointerMove={() => setAt(i)} onClick={() => pick(i)}>{o.label}{o.value === value && <Icon name="check" />}</li>)}</ul>}
    </div>
  )
}

/** JSON to our own server. Always comes back as a Result, also without a network. */
export async function post<T>(url: string, data: object): Promise<import('@/lib/types').Result<T>> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(25_000) })
    const j = await r.json().catch(() => null)
    return j && typeof j.ok === 'boolean' ? j : { ok: false, error: r.status === 429 ? 'many' : 'server' }
  } catch { return { ok: false, error: 'offline' } }
}

/** the time, ticking once every `seconds`; null on the server, so the first render is the same on both sides */
export function useNow(seconds = 30) {
  const [now, set] = useState<number | null>(null)
  const step = useCallback(() => set(Date.now()), [])
  useEffect(() => { step(); const t = setInterval(step, seconds * 1000); document.addEventListener('visibilitychange', step); return () => { clearInterval(t); document.removeEventListener('visibilitychange', step) } }, [step, seconds])
  return now
}
