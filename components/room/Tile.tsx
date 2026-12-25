'use client'

import { isTrackReference, useConnectionQualityIndicator, useIsSpeaking, VideoTrack, type TrackReference, type TrackReferenceOrPlaceholder } from '@livekit/components-react'
import { ConnectionQuality, facingModeFromLocalTrack, type LocalVideoTrack } from 'livekit-client'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon, useT } from '@/components/ui'
import { Face, useSize } from './bits'

/** width to height of the picture as it comes: a phone turned over changes it in the middle of a call */
function useRatio() {
  const [ratio, set] = useState(0)
  const see = (e: React.SyntheticEvent<HTMLVideoElement>) => { const v = e.currentTarget; if (v.videoWidth) set(v.videoWidth / v.videoHeight) }
  return { ratio, reset: set, on: { onLoadedMetadata: see, onResize: see, onPlaying: see } }
}

export function Tile({ at, photo, bare }: { at: TrackReferenceOrPlaceholder; photo?: string; bare?: boolean }) {
  const t = useT().room, p = at.participant, speaking = useIsSpeaking(p), { quality } = useConnectionQualityIndicator({ participant: p })
  const video = isTrackReference(at) && !at.publication.isMuted ? at : null, { ratio, reset, on } = useRatio(), shown = !!video
  useEffect(() => { if (!shown) reset(0) }, [shown, reset])
  const front = p.isLocal && (!video?.publication.track || facingModeFromLocalTrack(video.publication.track as LocalVideoTrack).facingMode !== 'environment')
  const name = p.isLocal ? t.you : p.name || '?', weak = !p.isLocal && (quality === ConnectionQuality.Poor || quality === ConnectionQuality.Lost)
  return (
    <div className={`tile${p.isLocal ? ' is-mine' : ''}${speaking ? ' is-speaking' : ''}${shown && ratio ? ' has-video' : ''}${shown && ratio && ratio < 1 ? ' is-tall' : ''}`} style={ratio ? { '--ar': ratio } as React.CSSProperties : undefined}>
      <Face name={p.name || '?'} photo={photo} />
      {video && <VideoTrack trackRef={video} className={front ? 'is-mirror' : ''} {...on} />}
      {!bare && <span className="tile-name">{weak && <Icon name="weak" />}{!p.isMicrophoneEnabled && <Icon name="micOff" />}<span>{name}</span>{weak && <span className="sr">, {t.weak}</span>}{!p.isMicrophoneEnabled && <span className="sr">, {t.mutedTag}</span>}</span>}
    </div>
  )
}

/** Somebody's screen: always whole, never cut. The button opens it on the whole window, on a phone turned sideways. */
export function Screen({ at, bare }: { at: TrackReference; bare?: boolean }) {
  const t = useT().room, box = useRef<HTMLDivElement>(null), { ratio, on } = useRatio()
  async function full() {
    const el = box.current!, v = el.querySelector('video') as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (el.requestFullscreen) { await el.requestFullscreen(); await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape') }
      else v?.webkitEnterFullscreen?.() // an iPhone gives the whole screen to a video only
    } catch { /* not allowed here: a computer does not turn its screen */ }
  }
  return (
    <div className="fit">
      <div className="tile tile--screen has-video" ref={box} style={ratio ? { '--ar': ratio } as React.CSSProperties : undefined}>
        <VideoTrack trackRef={at} {...on} />
        <span className="tile-name"><Icon name="screen" /><span>{t.sharing(at.participant.name || '?')}</span></span>
        {!bare && <button type="button" className="tile-btn" aria-label={t.full} title={t.full} onClick={full}><Icon name="expand" /></button>}
      </div>
    </div>
  )
}

const GAP = 10
/** Three and more people: the tiles are as big as the window allows, the last row stands in the middle. */
export function Grid({ n, children }: { n: number; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), { w, h } = useSize(ref)
  let best = { w: 0, h: 0, row: 0 }
  for (let c = 1; w && h && c <= n; c++) {
    const rows = Math.ceil(n / c), cw = (w - GAP * (c - 1)) / c, ch = (h - GAP * (rows - 1)) / rows
    const ratio = Math.min(16 / 9, Math.max(3 / 4, cw / ch)), tw = Math.floor(Math.min(cw, ch * ratio)), th = Math.floor(tw / ratio)
    if (tw * th > best.w * best.h) best = { w: tw, h: th, row: tw * c + GAP * (c - 1) }
  }
  return <div className="rm-grid" ref={ref}><div style={{ width: best.row, '--w': `${best.w}px`, '--h': `${best.h}px` } as React.CSSProperties}>{children}</div></div>
}

type Way = 'left' | 'right' | 'up' | 'down'
const WAYS: Record<string, Way> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
export type Item = { id: string; name: string; /** its place among the others */ at: number; node: React.ReactNode }
/**
 * People whose pictures can be moved: one dropped on another trades places with it. What is dropped past the others is told to onOut.
 * Only the look changes (CSS order), the elements stay where they are: a video that is moved in the page would blink.
 */
export function Faces({ items, lane, onSwap, onAim, onOut, onKey }: {
  items: Item[]; /** they stand in one line and it can be scrolled: a finger along it scrolls, across it takes a picture out */ lane?: 'x' | 'y'
  onSwap: (a: string, b: string) => void; onAim?: (at: { x: number; y: number } | null) => void; onOut?: (at: { x: number; y: number }) => void; onKey?: (way: Way) => boolean
}) {
  const t = useT().room, els = useRef(new Map<string, HTMLDivElement>()), was = useRef(new Map<string, DOMRect>()), moved = useRef(false)
  const from = useRef<{ id: string; x: number; y: number; rects: Map<string, DOMRect> } | null>(null)
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; box: DOMRect; over: string } | null>(null), lost = !!drag && !items.some((i) => i.id === drag.id)
  const rects = () => new Map([...els.current].map(([id, el]) => [id, el.getBoundingClientRect()]))

  // from where each one was to where it is now
  useLayoutEffect(() => {
    if (!was.current.size) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const [id, r] of was.current) {
      const el = els.current.get(id), n = el?.getBoundingClientRect(), x = r.left - (n?.left ?? 0), y = r.top - (n?.top ?? 0)
      if (el && n && !still && (Math.abs(x) > 1 || Math.abs(y) > 1)) el.animate([{ transform: `translate(${x}px, ${y}px)`, zIndex: 1 }, { transform: 'none', zIndex: 1 }], { duration: 320, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' })
    }
    was.current.clear()
  })
  // the one being moved has left the call
  useEffect(() => { if (lost) { from.current = null; setDrag(null); onAim?.(null) } }, [lost, onAim])

  function down(e: React.PointerEvent, id: string) {
    moved.current = false
    if (!e.button && e.isPrimary) from.current = { id, x: e.clientX, y: e.clientY, rects: new Map() }
  }
  function move(e: React.PointerEvent) {
    const f = from.current
    if (!f) return
    const x = e.clientX - f.x, y = e.clientY - f.y
    if (!moved.current) {
      if (Math.hypot(x, y) < 6) return
      if (lane && e.pointerType === 'touch' && (lane === 'y') === Math.abs(y) > Math.abs(x)) { from.current = null; return } // that is a scroll
      moved.current = true; f.rects = rects(); e.currentTarget.setPointerCapture(e.pointerId)
    }
    const over = [...f.rects].find(([id, r]) => id !== f.id && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)?.[0] ?? ''
    setDrag({ id: f.id, x, y, box: f.rects.get(f.id)!, over }); onAim?.(over ? null : { x: e.clientX, y: e.clientY })
  }
  function up(e: React.PointerEvent, drop: boolean) {
    const f = from.current
    from.current = null
    if (!f || !drag) return
    was.current = rects()
    if (drop && drag.over) onSwap(f.id, drag.over); else if (drop) onOut?.({ x: e.clientX, y: e.clientY })
    setDrag(null); onAim?.(null)
  }
  function key(e: React.KeyboardEvent, me: Item) {
    const way = WAYS[e.key]
    if (!way || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault()
    was.current = rects()
    if (onKey?.(way)) return
    const next = items.find((i) => i.at === me.at + (way === 'left' || way === 'up' ? -1 : 1))
    if (next) onSwap(me.id, next.id)
  }
  return items.map((i) => {
    const on = drag?.id === i.id ? drag : null
    return (
      <div key={i.id} className={`mv${on ? ' is-dragged' : ''}${drag?.over === i.id ? ' is-target' : ''}`} style={{ order: i.at, touchAction: lane ? `pan-${lane}` : 'none' }} role="group" tabIndex={0} aria-label={t.move(i.name)}
        onPointerDown={(e) => down(e, i.id)} onPointerMove={move} onPointerUp={(e) => up(e, true)} onPointerCancel={(e) => up(e, false)} onKeyDown={(e) => key(e, i)} onClickCapture={(e) => { if (moved.current) e.stopPropagation(); moved.current = false }}>
        <div className="mv-in" ref={(el) => { if (el) els.current.set(i.id, el); else els.current.delete(i.id) }} style={on ? { position: 'fixed', zIndex: 5, inset: 'auto', left: on.box.left, top: on.box.top, width: on.box.width, height: on.box.height, transform: `translate(${on.x}px, ${on.y}px)` } : undefined}>{i.node}<span className="grip" /></div>
      </div>
    )
  })
}

export type Side = 'right' | 'left' | 'top' | 'bottom'
/** Somebody's screen with the people next to it. Any of them taken to another side of the window brings the rest along. */
export function Share({ screen, items, sides, side, onSide, onSwap }: { screen: React.ReactNode; items: Item[]; sides: Side[]; side: Side; onSide: (s: Side) => void; onSwap: (a: string, b: string) => void }) {
  const box = useRef<HTMLDivElement>(null), strip = useRef<HTMLDivElement>(null), size = useSize(strip), [aim, setAim] = useState<Side | null>(null), [long, setLong] = useState(false)
  const line = side === 'left' || side === 'right' ? 'y' : 'x'
  useLayoutEffect(() => { const el = strip.current!; setLong(line === 'y' ? el.scrollHeight > el.clientHeight + 1 : el.scrollWidth > el.clientWidth + 1) }, [line, size, items.length])
  const near = ({ x, y }: { x: number; y: number }) => {
    const r = box.current!.getBoundingClientRect(), far = { left: (x - r.left) / r.width, right: (r.right - x) / r.width, top: (y - r.top) / r.height, bottom: (r.bottom - y) / r.height }
    return sides.reduce((a, b) => (far[b] < far[a] ? b : a))
  }
  const look = useRef((at: { x: number; y: number } | null) => setAim(at && near(at)))
  useEffect(() => { look.current = (at) => setAim(at && near(at)) })
  const [onAim] = useState(() => (at: { x: number; y: number } | null) => look.current(at))
  const key = (way: Way) => { const to = ({ left: 'left', right: 'right', up: 'top', down: 'bottom' } as const)[way]; if ((way === 'left' || way === 'right') === (line === 'x') || !sides.includes(to)) return false; onSide(to); return true }
  return (
    <div className={`rm-in rm-share is-${side}`} ref={box}>
      {screen}
      <div className={`rm-strip${long ? ' is-long' : ''}`} ref={strip}><Faces items={items} lane={long ? line : undefined} onSwap={onSwap} onAim={onAim} onOut={(at) => onSide(near(at))} onKey={key} /></div>
      {aim && aim !== side && <span className={`rm-zone is-${aim}`} />}
    </div>
  )
}

export type Spot = { x: number; y: number }
const EDGE = 28
/** The small video over the big one. It stays where it is put (arrows on a keyboard), a quick throw sends it to the edge; a click swaps the two. */
export function Floating({ label, hint, spot, onSpot, onClick, children }: { label: string; hint: string; /** from 0 to 1 of the free room: a window made smaller keeps it in place */ spot: Spot; onSpot: (s: Spot) => void; onClick: () => void; children: React.ReactNode }) {
  const layer = useRef<HTMLDivElement>(null), el = useRef<HTMLDivElement>(null), box = useSize(layer), own = useSize(el), [drag, setDrag] = useState<Spot | null>(null)
  const from = useRef<{ px: number; py: number; x: number; y: number; at: number; vx: number; vy: number } | null>(null), moved = useRef(false)
  const free = { x: Math.max(0, box.w - own.w), y: Math.max(0, box.h - own.h) }, at = drag ?? { x: spot.x * free.x, y: spot.y * free.y }
  const within = (v: number, max: number) => Math.min(max, Math.max(0, v))

  function down(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button) return
    e.currentTarget.setPointerCapture(e.pointerId)
    moved.current = false
    from.current = { px: e.clientX, py: e.clientY, ...at, at: e.timeStamp, vx: 0, vy: 0 }
  }
  function move(e: React.PointerEvent) {
    const f = from.current
    if (!f || (!moved.current && Math.hypot(e.clientX - f.px, e.clientY - f.py) < 6)) return
    moved.current = true
    const next = { x: within(f.x + e.clientX - f.px, free.x), y: within(f.y + e.clientY - f.py, free.y) }, dt = Math.max(1, e.timeStamp - f.at)
    if (drag) { f.vx = (next.x - drag.x) / dt; f.vy = (next.y - drag.y) / dt }
    f.at = e.timeStamp
    setDrag(next)
  }
  function up(e: React.PointerEvent) {
    const f = from.current
    from.current = null
    if (!f || !drag) return
    const thrown = e.timeStamp - f.at < 60
    const rest = (v: number, speed: number, max: number) => { if (!max) return 1; const to = thrown && Math.abs(speed) > 0.7 ? (speed > 0 ? max : 0) : v; return to < EDGE ? 0 : to > max - EDGE ? 1 : to / max }
    onSpot({ x: rest(drag.x, f.vx, free.x), y: rest(drag.y, f.vy, free.y) }); setDrag(null)
  }
  function key(e: React.KeyboardEvent) {
    const to = ({ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const)[WAYS[e.key]]
    if (to) { e.preventDefault(); onSpot({ x: within(spot.x + to[0] / 4, 1), y: within(spot.y + to[1] / 4, 1) }) }
  }
  return (
    <div className="rm-in rm-float" ref={layer}>
      <div className={`rm-self${drag ? ' is-dragged' : ''}`} ref={el} style={{ transform: `translate(${at.x}px, ${at.y}px)`, visibility: box.w && own.w ? undefined : 'hidden' }}>
        {children}
        <button type="button" aria-label={label} title={hint} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onClick={() => { if (!moved.current) onClick(); moved.current = false }} />
        <span className="grip" />
      </div>
    </div>
  )
}
