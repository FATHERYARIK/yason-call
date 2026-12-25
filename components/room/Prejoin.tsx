'use client'

import { createLocalAudioTrack, createLocalTracks, createLocalVideoTrack, LocalAudioTrack, LocalVideoTrack, MediaDeviceFailure, type Room } from 'livekit-client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { People } from '@/components/People'
import { Icon, useT } from '@/components/ui'
import { LIMITS } from '@/lib/types'
import { Face } from './bits'
import type { Media } from './Call'
import type { RoomView } from './RoomApp'

type Trouble = 'denied' | 'busy' | 'none' | ''
const trouble = (e: unknown): Trouble => { const f = MediaDeviceFailure.getFailure(e); return f === MediaDeviceFailure.PermissionDenied ? 'denied' : f === MediaDeviceFailure.DeviceInUse ? 'busy' : 'none' }
const keep = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* blocked storage */ } }

/**
 * The way in: a name and a button, nothing to work out. The microphone is wanted from the start, the browser asks for it
 * after "Join" and nobody waits for the answer; the camera is turned on here by those who want to be seen.
 */
export function Prejoin({ view, room, busy, problem, onJoin }: { view: RoomView; room: Room; busy: boolean; problem: string; onJoin: (name: string, media: Media) => void }) {
  const d = useT(), t = d.room, input = useRef<HTMLInputElement>(null), el = useRef<HTMLVideoElement>(null)
  const [name, setName] = useState(''), [nameErr, setNameErr] = useState(false), [mic, setMic] = useState(true), [video, setVideo] = useState<LocalVideoTrack | null>(null), [asking, setAsking] = useState(false), [bad, setBad] = useState<Trouble>('')
  const audio = useRef<Promise<LocalAudioTrack | null> | null>(null), cam = useRef<LocalVideoTrack | null>(null), alive = useRef(true), joined = useRef(false)

  useEffect(() => {
    let had = ''
    try { had = view.isHost ? view.host : localStorage.getItem('call-name') ?? '' } catch { /* blocked storage */ }
    setName(had)
    if (!had && matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [view.isHost, view.host])
  const show = (track: LocalVideoTrack | null) => { if (track && !alive.current) return track.stop(); cam.current = track; setVideo(track) }
  const hush = () => { void audio.current?.then((a) => a?.stop()); audio.current = null }
  // tracks that did not go into a call are switched off, or the camera's light would stay on
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (!joined.current) { cam.current?.stop(); hush() } } }, [])
  useEffect(() => { const v = el.current; if (!video || !v) return; video.attach(v); return () => { video.detach(v) } }, [video])
  useEffect(() => { if (problem) joined.current = false }, [problem])
  // turned on the last time and still allowed: on again
  useEffect(() => {
    let on = true
    try { if (localStorage.getItem('call-cam') !== '1') return } catch { return }
    void navigator.permissions?.query({ name: 'camera' as PermissionName }).then(async (p) => { if (on && p.state === 'granted' && !cam.current) show(await createLocalVideoTrack({ ...room.options.videoCaptureDefaults })) }).catch(() => null)
    return () => { on = false }
  }, [room])

  const camera = useCallback(async () => {
    setBad('')
    if (cam.current) { cam.current.stop(); show(null); keep('call-cam', '0'); return }
    setAsking(true)
    const wish = { ...room.options.videoCaptureDefaults }, both = mic && !audio.current
    try {
      // one question of the browser instead of two
      const list = await createLocalTracks({ video: wish, audio: both ? { ...room.options.audioCaptureDefaults } : false }).catch((e) => { if (!both || trouble(e) === 'denied') throw e; return createLocalTracks({ video: wish, audio: false }) })
      for (const x of list) if (x instanceof LocalVideoTrack) show(x); else if (x instanceof LocalAudioTrack) { if (alive.current) audio.current = Promise.resolve(x); else x.stop() }
      keep('call-cam', '1')
    } catch (e) { setBad(trouble(e)) }
    setAsking(false)
  }, [mic, room])

  function enter(e: React.FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n) { setNameErr(true); input.current?.focus(); return }
    if (!view.isHost) keep('call-name', n)
    if (mic) audio.current ??= createLocalAudioTrack({ ...room.options.audioCaptureDefaults }).catch(() => null)
    joined.current = true
    onJoin(n, { video: cam.current, audio: audio.current })
  }
  return (
    <form className="card my my--one join" onSubmit={enter} noValidate>
      <div className={`join-look${video ? ' is-on' : ''}`}><div>{video && <video ref={el} autoPlay muted playsInline />}</div></div>
      {!video && view.host && <Face name={view.host} photo={view.photo} />}
      <div><h1>{view.title || view.host || t.instant}</h1>{view.title && view.host && !view.isHost && <p className="muted">{view.host}</p>}<People code={view.code} now={view.people} /></div>
      <div className="field"><label htmlFor="who">{t.yourName}</label><input ref={input} id="who" className="input" autoComplete="name" enterKeyHint="go" maxLength={LIMITS.name} value={name} aria-invalid={nameErr || undefined} aria-describedby={nameErr ? 'who-e' : undefined} onChange={(e) => { setName(e.target.value); setNameErr(false) }} />{nameErr && <p className="err" id="who-e">{d.errors.name}</p>}</div>
      <div className="join-media">
        <button type="button" className="tgl" aria-pressed={mic} onClick={() => { if (mic) hush(); setMic(!mic) }}><Icon name={mic ? 'mic' : 'micOff'} /><span>{t.mic}<small aria-hidden="true">{mic ? t.micIs : t.micIsOff}</small></span></button>
        <button type="button" className="tgl" aria-pressed={!!video} disabled={asking} onClick={camera}><Icon name={video ? 'video' : 'videoOff'} /><span>{t.camera}<small aria-hidden="true">{video ? t.camIs : t.camIsOff}</small></span></button>
      </div>
      {bad && <p className="hint" role="alert">{bad === 'denied' ? t.deniedText : bad === 'busy' ? t.busy : t.noCam}</p>}
      {problem && <p className="note note--red" role="alert">{problem}</p>}
      <button className="btn btn--main btn--big" disabled={busy || asking} data-busy={busy || undefined}>{busy ? t.joining : t.join}</button>
    </form>
  )
}
