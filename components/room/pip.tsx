'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { toast, useT } from '@/components/ui'

type Dpip = { requestWindow: (o: { width: number; height: number }) => Promise<Window> }
const mini = () => (window as Window & { documentPictureInPicture?: Dpip }).documentPictureInPicture

/** The new window is empty: it gets the page's colours, language and styles, and is shown when they are there. */
async function dress(w: Window, title: string) {
  const from = document.documentElement, to = w.document.documentElement
  for (const a of ['lang', 'style', 'data-theme']) if (from.hasAttribute(a)) to.setAttribute(a, from.getAttribute(a)!)
  w.document.title = title
  const waits = [...document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style')].map((x) => {
    const y = w.document.importNode(x, true) as HTMLLinkElement
    if (x.tagName === 'STYLE') { w.document.head.append(y); return null }
    y.href = (x as HTMLLinkElement).href
    return new Promise((r) => { y.onload = y.onerror = r; w.document.head.append(y) })
  })
  await Promise.race([Promise.all(waits), new Promise((r) => setTimeout(r, 2000))])
}

/**
 * The call over all other windows. Chrome and Edge on a computer give a real window with buttons; the others
 * (Safari, phones) can only take one video out, `pick` says which. Where there is neither, `can` is false.
 */
export function usePip(title: string) {
  const t = useT().room, [win, setWin] = useState<Window | null>(null), [video, setVideo] = useState(false)
  useEffect(() => {
    const see = () => setVideo(!!document.pictureInPictureElement)
    document.addEventListener('enterpictureinpicture', see); document.addEventListener('leavepictureinpicture', see)
    return () => { document.removeEventListener('enterpictureinpicture', see); document.removeEventListener('leavepictureinpicture', see); if (document.pictureInPictureElement) void document.exitPictureInPicture().catch(() => null) }
  }, [])
  useEffect(() => () => win?.close(), [win]) // the call is over

  async function toggle(pick: () => HTMLVideoElement | null | undefined) {
    if (win) return win.close()
    try {
      if (document.pictureInPictureElement) return await document.exitPictureInPicture()
      const d = mini()
      if (!d) { const v = pick(); if (v) await v.requestPictureInPicture(); else toast(t.pipNone); return }
      const w = await d.requestWindow({ width: 400, height: 330 })
      let open = true
      w.addEventListener('pagehide', () => { open = false; setWin(null) })
      await dress(w, title)
      if (open) setWin(w)
    } catch (e) { console.warn(e); toast(t.pipFail, true) }
  }
  return { can: !!mini() || document.pictureInPictureEnabled === true, on: !!win || video, win, toggle, close: () => win?.close() }
}

export const Mini = ({ win, children }: { win: Window; children: React.ReactNode }) => createPortal(<div className="pip dark">{children}</div>, win.document.body)
