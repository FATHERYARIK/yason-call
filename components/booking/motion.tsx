'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** One view at a time: the old one slides away, the new one comes in from the side it lies on. `order` says which is further on. */
export function useScene<S extends string>(first: S, order: (s: S) => number) {
  const [now, setNow] = useState<{ scene: S; cls: string }>({ scene: first, cls: '' })
  const cur = useRef(first), timer = useRef(0), rank = useRef(order)
  useEffect(() => { rank.current = order })
  useEffect(() => () => clearTimeout(timer.current), [])
  const show = useCallback((s: S) => {
    if (s === cur.current) return
    const dir = rank.current(s) < rank.current(cur.current) ? 'is-back' : 'is-next'
    cur.current = s
    clearTimeout(timer.current)
    setNow((x) => ({ ...x, cls: `is-out ${dir}` }))
    timer.current = window.setTimeout(() => setNow({ scene: s, cls: dir }), calm() ? 0 : 130)
  }, [])
  return { scene: now.scene, cls: now.cls, show }
}

/** A box that grows and shrinks smoothly with what is inside, so nothing under it jumps. */
export function Smooth({ children, className }: { children: React.ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let first = true, frame = 0
    const fit = () => {
      const b = box.current, i = inner.current
      if (!b || !i) return
      b.style.height = `${Math.ceil(i.getBoundingClientRect().height) + 12}px` // 12: the box's own padding, room for focus rings
      if (first) { first = false; requestAnimationFrame(() => b.classList.add('is-on')) }
    }
    // in the next frame: a size changed inside an observer makes other observers complain
    const o = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit) })
    o.observe(inner.current!)
    return () => { cancelAnimationFrame(frame); o.disconnect() }
  }, [])
  return <div className="smooth" ref={box}><div className={className} ref={inner}>{children}</div></div>
}
