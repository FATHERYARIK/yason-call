'use client'

import { isTrackReference, useConnectionQualityIndicator, useIsSpeaking, VideoTrack, type TrackReference, type TrackReferenceOrPlaceholder } from '@livekit/components-react'
import { ConnectionQuality, facingModeFromLocalTrack, type LocalVideoTrack } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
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
    <div className={`tile${speaking ? ' is-speaking' : ''}${shown && ratio ? ' has-video' : ''}${shown && ratio && ratio < 1 ? ' is-tall' : ''}`} style={ratio ? { '--ar': ratio } as React.CSSProperties : undefined}>
      <Face name={p.name || '?'} photo={photo} />
      {video && <VideoTrack trackRef={video} className={front ? 'is-mirror' : ''} {...on} />}
      {!bare && <span className="tile-name">{weak && <Icon name="weak" />}{!p.isMicrophoneEnabled && <Icon name="micOff" />}<span>{name}</span>{weak && <span className="sr">, {t.weak}</span>}{!p.isMicrophoneEnabled && <span className="sr">, {t.mutedTag}</span>}</span>}
    </div>
  )
}

/** Somebody's screen: always whole, never cut. The button opens it on the whole window, on a phone turned sideways. */
export function Screen({ at }: { at: TrackReference }) {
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
        <button type="button" className="tile-btn" aria-label={t.full} title={t.full} onClick={full}><Icon name="expand" /></button>
      </div>
    </div>
  )
}

const GAP = 10
/** Three and more people: the tiles are as big as the window allows, the last row stands in the middle. */
export function Grid({ children }: { children: React.ReactNode[] }) {
  const ref = useRef<HTMLDivElement>(null), { w, h } = useSize(ref), n = children.length
  let best = { w: 0, h: 0, row: 0 }
  for (let c = 1; w && h && c <= n; c++) {
    const rows = Math.ceil(n / c), cw = (w - GAP * (c - 1)) / c, ch = (h - GAP * (rows - 1)) / rows
    const ratio = Math.min(16 / 9, Math.max(3 / 4, cw / ch)), tw = Math.floor(Math.min(cw, ch * ratio)), th = Math.floor(tw / ratio)
    if (tw * th > best.w * best.h) best = { w: tw, h: th, row: tw * c + GAP * (c - 1) }
  }
  return <div className="rm-grid" ref={ref}><div style={{ width: best.row, '--w': `${best.w}px`, '--h': `${best.h}px` } as React.CSSProperties}>{children}</div></div>
}

/** The small video over the big one. It can be dragged to any corner (arrows on a keyboard); a click swaps the two. */
export function Floating({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  const layer = useRef<HTMLDivElement>(null), el = useRef<HTMLDivElement>(null), box = useSize(layer), own = useSize(el)
  const [corner, setCorner] = useState({ x: 1, y: 1 }), [drag, setDrag] = useState<{ x: number; y: number } | null>(null)
  const from = useRef<{ px: number; py: number; x: number; y: number; at: number; vx: number; vy: number } | null>(null), moved = useRef(false)
  const free = { x: Math.max(0, box.w - own.w), y: Math.max(0, box.h - own.h) }, at = drag ?? { x: corner.x * free.x, y: corner.y * free.y }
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
  function up() {
    const f = from.current
    from.current = null
    if (!f || !drag) return
    // a flick carries it on: where it would stop in a fifth of a second
    setCorner({ x: drag.x + f.vx * 200 > free.x / 2 ? 1 : 0, y: drag.y + f.vy * 200 > free.y / 2 ? 1 : 0 }); setDrag(null)
  }
  function key(e: React.KeyboardEvent) {
    const to = ({ ArrowLeft: { x: 0 }, ArrowRight: { x: 1 }, ArrowUp: { y: 0 }, ArrowDown: { y: 1 } } as Record<string, Partial<typeof corner>>)[e.key]
    if (to) { e.preventDefault(); setCorner({ ...corner, ...to }) }
  }
  return (
    <div className="rm-in rm-float" ref={layer}>
      <div className={`rm-self${drag ? ' is-dragged' : ''}`} ref={el} style={{ transform: `translate(${at.x}px, ${at.y}px)`, visibility: box.w && own.w ? undefined : 'hidden' }}>
        {children}
        <button type="button" aria-label={label} title={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onClick={() => { if (!moved.current) onClick(); moved.current = false }} />
      </div>
    </div>
  )
}
