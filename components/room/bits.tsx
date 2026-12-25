'use client'

/** Small parts of the room that know nothing about the video library: the waiting page uses them too. */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Icon, type IconName } from '@/components/ui'

export const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((x) => [...x][0] ?? '').join('').toUpperCase() || '?'

/** A person without a picture: the host's photo or the first letters of the name. */
export const Face = ({ name, photo }: { name: string; photo?: string }) => <span className="face" aria-hidden="true">{photo ? <img src={`/files/${photo}`} alt="" /> : initials(name)}</span>

export type CtlProps = { icon: IconName; label: string; title?: string; onClick: () => void; off?: boolean; on?: boolean; live?: boolean; pressed?: boolean; end?: boolean; disabled?: boolean; badge?: number; badgeText?: string }
/** A button of the room: the picture with its name under it, so nobody has to guess. */
export function Ctl({ icon, label, title, onClick, off, on, live, pressed, end, disabled, badge, badgeText }: CtlProps) {
  return (
    <button type="button" className={`ctl${off ? ' is-off' : ''}${on ? ' is-on' : ''}${live ? ' is-live' : ''}${end ? ' ctl--end' : ''}`} title={title} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={icon} fill={end} /><span className="ctl-name">{label}</span>
      {!!badge && <span className="ctl-badge"><span className="sr">, {badgeText} </span>{badge > 9 ? '9+' : badge}</span>}
    </button>
  )
}

export function useMedia(query: string) {
  const [on, setOn] = useState(() => matchMedia(query).matches)
  useEffect(() => { const m = matchMedia(query), see = () => setOn(m.matches); see(); m.addEventListener('change', see); return () => m.removeEventListener('change', see) }, [query])
  return on
}

/** The size of an element, always up to date. Watched by the window the element is in: the mini window goes on when the tab is hidden, the tab does not. */
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, set] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current!, w = el.ownerDocument.defaultView as (Window & typeof globalThis) | null, see = () => set((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }))
    if (!w) return
    let frame = 0
    const o = new w.ResizeObserver(() => { w.cancelAnimationFrame(frame); frame = w.requestAnimationFrame(see) })
    see(); o.observe(el)
    return () => { o.disconnect(); w.cancelAnimationFrame(frame) }
  }, [ref])
  return size
}

const mac = () => /Mac|iPhone|iPad/.test(navigator.platform)
export const keyWords = (letter: string) => (mac() ? `⌘${letter}` : `Ctrl + ${letter}`)
/** Ctrl or ⌘ with a letter. By the place of the key, so any keyboard layout will do; single letters are left to screen readers and voice input. */
export function useKeys(keys: Record<string, () => void>, more: Window | null = null) {
  const now = useRef(keys)
  useEffect(() => { now.current = keys })
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const go = now.current[e.code]
      if (!go || !(mac() ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return
      e.preventDefault()
      if (!e.repeat) go()
    }
    for (const w of [window, more]) w?.addEventListener('keydown', on)
    return () => { for (const w of [window, more]) w?.removeEventListener('keydown', on) }
  }, [more])
}

/** an iPhone lays its keyboard over the page: what is fixed to the window is made as tall as the part still seen */
export function useAboveKeyboard(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const v = window.visualViewport, el = ref.current
    if (!v || !el || !matchMedia('(pointer: coarse)').matches) return
    const fit = () => {
      const up = v.scale === 1 && document.documentElement.clientHeight - v.height > 100
      el.style.top = up ? `${v.offsetTop}px` : ''; el.style.bottom = up ? 'auto' : ''; el.style.height = up ? `${v.height}px` : ''
    }
    v.addEventListener('resize', fit); v.addEventListener('scroll', fit)
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit) }
  }, [ref])
}

/** the screen of a phone must not go dark in the middle of a call */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, on = true
    const hold = async () => { if (document.visibilityState === 'visible') try { const l = await navigator.wakeLock?.request('screen'); if (on) lock = l ?? null; else void l?.release() } catch { /* not supported or low battery */ } }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => { on = false; document.removeEventListener('visibilitychange', hold); void lock?.release().catch(() => null) }
  }, [])
}

let audio: AudioContext | null = null, rang = 0
/** Called inside a click: a sound that starts later by itself would be kept silent, above all in Safari. */
export function wakeSound() {
  try { if (!audio || audio.state === 'closed') audio = new AudioContext(); if (audio.state !== 'running') void audio.resume().catch(() => null) } catch { /* no sound then */ }
}
export function endSound() { void audio?.close().catch(() => null); audio = null }
/** Two bell notes when somebody comes in: heard over a talk and from another tab, played where the call is played. Several people at once ring once. */
export async function chime(sink = '') {
  if (Date.now() - rang < 1200) return
  rang = Date.now()
  wakeSound()
  const a = audio as (AudioContext & { sinkId?: unknown; setSinkId?: (id: string) => Promise<void> }) | null, to = sink === 'default' ? '' : sink
  if (!a) return
  try {
    if (a.setSinkId && a.sinkId !== to) await a.setSinkId(to).catch(() => null)
    if (a.state !== 'running') await Promise.race([a.resume(), new Promise((r) => setTimeout(r, 400))])
    if (a.state !== 'running') return // a late ring would only puzzle
    const now = a.currentTime + 0.02
    for (const [f, at] of [[659.3, 0], [987.8, 0.16]]) for (const [n, loud] of [[1, 0.26], [2, 0.05]]) { // the second tone is what makes it a bell and not a beep
      const o = a.createOscillator(), g = a.createGain(), t = now + at
      o.frequency.value = f * n
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8)
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.85)
    }
  } catch { /* no sound then */ }
}
