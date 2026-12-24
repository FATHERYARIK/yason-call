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

/** the size of an element, always up to date */
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, set] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current!, see = () => set((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }))
    let frame = 0
    const o = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(see) })
    see(); o.observe(el)
    return () => { o.disconnect(); cancelAnimationFrame(frame) }
  }, [ref])
  return size
}

const mac = () => /Mac|iPhone|iPad/.test(navigator.platform)
export const keyWords = (letter: string) => (mac() ? `⌘${letter}` : `Ctrl + ${letter}`)
/** Ctrl or ⌘ with a letter. By the place of the key, so any keyboard layout will do; single letters are left to screen readers and voice input. */
export function useKeys(keys: Record<string, () => void>) {
  const now = useRef(keys)
  useEffect(() => { now.current = keys })
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const go = now.current[e.code]
      if (!go || !(mac() ? e.metaKey : e.ctrlKey) || e.altKey || e.shiftKey) return
      e.preventDefault()
      if (!e.repeat) go()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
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
/** two soft notes when somebody comes in: the host may be looking at another tab */
export function chime() {
  try {
    const a = new AudioContext(), out = a.createGain()
    out.connect(a.destination); out.gain.setValueAtTime(0.06, a.currentTime); out.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5)
    for (const [f, at] of [[587, 0], [784, 0.12]]) { const o = a.createOscillator(); o.frequency.value = f; o.connect(out); o.start(a.currentTime + at); o.stop(a.currentTime + 0.5) }
    setTimeout(() => void a.close(), 800)
  } catch { /* no sound then */ }
}
