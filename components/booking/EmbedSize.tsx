'use client'

import { useEffect } from 'react'

/** Tells the page around the widget how tall it is, so its frame never needs a scroll bar, and that Escape was pressed. */
export function EmbedSize() {
  useEffect(() => {
    if (window.parent === window) return
    let last = 0
    const el = document.querySelector('.embed')!
    const tell = () => { const h = Math.ceil(el.getBoundingClientRect().height); if (h && h !== last) window.parent.postMessage({ type: 'yason-call:height', height: (last = h) }, '*') }
    const o = new ResizeObserver(tell)
    o.observe(el); tell()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) window.parent.postMessage({ type: 'yason-call:escape' }, '*') }
    addEventListener('keydown', key)
    return () => { o.disconnect(); removeEventListener('keydown', key) }
  }, [])
  return null
}
