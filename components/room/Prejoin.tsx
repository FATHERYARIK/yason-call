'use client'

import { createAudioAnalyser, createLocalAudioTrack, createLocalTracks, createLocalVideoTrack, LocalAudioTrack, LocalVideoTrack, MediaDeviceFailure, type Room } from 'livekit-client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon, Select, useLang, useNow, useT } from '@/components/ui'
import { shortWords } from '@/lib/time'
import { LIMITS } from '@/lib/types'
import type { Media } from './Call'
import type { RoomView } from './RoomApp'

type Trouble = 'denied' | 'busy' | 'none' | ''
const trouble = (e: unknown): Trouble => { const f = MediaDeviceFailure.getFailure(e); return f === MediaDeviceFailure.PermissionDenied ? 'denied' : f === MediaDeviceFailure.DeviceInUse ? 'busy' : 'none' }

/** Before the call: the name, a look at oneself, a check of the microphone. The tracks opened here go into the call. */
export function Prejoin({ view, room, busy, problem, onJoin }: { view: RoomView; room: Room; busy: boolean; problem: string; onJoin: (name: string, media: Media) => void }) {
  const d = useT(), t = d.room, lang = useLang(), now = useNow(60)
  const [name, setName] = useState(''), [nameErr, setNameErr] = useState(false)
  const [video, setVideo] = useState<LocalVideoTrack | null>(null), [audio, setAudio] = useState<LocalAudioTrack | null>(null)
  const [known, setKnown] = useState(false), [asked, setAsked] = useState(false), [asking, setAsking] = useState(false), [bad, setBad] = useState<Trouble>(''), [list, setList] = useState<MediaDeviceInfo[]>([])
  const el = useRef<HTMLVideoElement>(null), input = useRef<HTMLInputElement>(null), joined = useRef(false), media = useRef<Media>({ video: null, audio: null })
  media.current = { video, audio }

  useEffect(() => { try { setName(view.isHost ? view.host : localStorage.getItem('call-name') ?? '') } catch { /* blocked storage */ } }, [view.isHost, view.host])
  // tracks that did not go into a call are switched off, or the camera's light would stay on
  useEffect(() => () => { if (!joined.current) { media.current.video?.stop(); media.current.audio?.stop() } }, [])
  useEffect(() => { const v = el.current; if (!video || !v) return; video.attach(v); return () => { video.detach(v) } }, [video])
  const look = useCallback(async () => { try { setList((await navigator.mediaDevices.enumerateDevices()).filter((x) => x.deviceId)) } catch { /* none */ } }, [])

  const ask = useCallback(async () => {
    setAsking(true); setBad('')
    const videoOpts = { resolution: room.options.videoCaptureDefaults?.resolution, facingMode: 'user' as const }
    try {
      for (const x of await createLocalTracks({ audio: true, video: videoOpts })) if (x instanceof LocalVideoTrack) setVideo(x); else if (x instanceof LocalAudioTrack) setAudio(x)
    } catch (e) {
      // both at once did not work: maybe there is no camera, or only one of them is busy
      let why = trouble(e)
      if (why !== 'denied') {
        const [a, v] = await Promise.allSettled([createLocalAudioTrack(), createLocalVideoTrack(videoOpts)])
        if (a.status === 'fulfilled') setAudio(a.value)
        if (v.status === 'fulfilled') setVideo(v.value)
        if (a.status === 'fulfilled' || v.status === 'fulfilled') why = ''
      }
      setBad(why)
    }
    setAsked(true); setAsking(false); void look()
  }, [look, room])
  // allowed before: no need for one more button
  useEffect(() => {
    let on = true
    Promise.all((['camera', 'microphone'] as PermissionName[]).map((n) => navigator.permissions.query({ name: n }))).then((r) => { if (on && r.every((x) => x.state === 'granted')) return ask() }).catch(() => null).finally(() => { if (on) setKnown(true) })
    return () => { on = false }
  }, [ask])
  useEffect(() => { navigator.mediaDevices?.addEventListener?.('devicechange', look); return () => navigator.mediaDevices?.removeEventListener?.('devicechange', look) }, [look])

  async function toggle(kind: 'video' | 'audio') {
    if (!asked) return ask()
    const cur = kind === 'video' ? video : audio
    if (cur) { cur.stop(); if (kind === 'video') setVideo(null); else setAudio(null); return }
    try {
      if (kind === 'video') setVideo(await createLocalVideoTrack({ ...room.options.videoCaptureDefaults })); else setAudio(await createLocalAudioTrack({ ...room.options.audioCaptureDefaults }))
      setBad('')
    } catch (e) { setBad(trouble(e)) }
  }
  async function choose(kind: MediaDeviceKind, id: string) {
    await room.switchActiveDevice(kind, id).catch(() => null)
    try { if (kind === 'videoinput') await video?.setDeviceId(id); if (kind === 'audioinput') await audio?.setDeviceId(id) } catch (e) { setBad(trouble(e)) }
    void look(); setTick((n) => n + 1)
  }
  const [, setTick] = useState(0)
  // nobody gets in unseen and unheard by mistake: Enter first asks for the camera, going in without it is a button of its own
  const without = known && !asked && !asking
  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!asked) { if (!asking) void ask(); return }
    enter()
  }
  function enter() {
    const n = name.trim()
    if (!n) { setNameErr(true); input.current?.focus(); return }
    if (!view.isHost) try { localStorage.setItem('call-name', n) } catch { /* blocked storage */ }
    joined.current = true
    onJoin(n, media.current)
  }
  useEffect(() => { if (problem) joined.current = false }, [problem])

  const pick = (kind: MediaDeviceKind, label: string, current?: string) => {
    const some = list.filter((x) => x.kind === kind && x.label)
    if (some.length < 2) return null
    return <div className="field"><span className="label">{label}</span><Select label={label} value={some.some((x) => x.deviceId === current) ? current! : some[0].deviceId} options={some.map((x) => ({ value: x.deviceId, label: x.label }))} onChange={(id) => choose(kind, id)} /></div>
  }
  return (
    <div className="pre">
      <div className="pre-view">
        <div className="tile">
          {video ? <video ref={el} className="is-mirror" autoPlay muted playsInline /> : (
            <div className="pre-off">
              {!asked && !asking ? <><button type="button" className="btn btn--main" onClick={ask}><Icon name="video" />{t.enable}</button><p>{t.enableText}</p></> : <><Icon name="videoOff" /><p>{asking ? d.loading : t.camOff}</p></>}
            </div>
          )}
          {(asked || asking) && <div className="pre-btns">
            <button type="button" className={`ctl${audio ? '' : ' is-off'}`} aria-pressed={!!audio} aria-label={audio ? t.micOn : t.micOff} title={audio ? t.micOn : t.micOff} disabled={asking} onClick={() => toggle('audio')}><Icon name={audio ? 'mic' : 'micOff'} /></button>
            <button type="button" className={`ctl${video ? '' : ' is-off'}`} aria-pressed={!!video} aria-label={video ? t.camOn : t.camOffBtn} title={video ? t.camOn : t.camOffBtn} disabled={asking} onClick={() => toggle('video')}><Icon name={video ? 'video' : 'videoOff'} /></button>
          </div>}
        </div>
        {audio && <Level track={audio} hint={t.check} />}
      </div>
      <form className="card pre-form" onSubmit={submit} noValidate>
        <div>
          <h1>{view.title || t.ready}</h1>
          <p className="muted">{view.isHost ? t.hostReady : view.host}{view.kind === 'booking' && now ? <><br />{shortWords(new Date(view.startsAt), Intl.DateTimeFormat().resolvedOptions().timeZone, lang)}</> : null}</p>
        </div>
        {bad && <div className="note note--amber" role="alert"><Icon name="warn" /><span>{bad === 'denied' ? <><b>{t.denied}</b><br />{t.deniedText}</> : bad === 'busy' ? t.busy : t.noDevices}</span></div>}
        <div className="field"><label htmlFor="who">{t.yourName}</label><input ref={input} id="who" className="input" autoComplete="name" maxLength={LIMITS.name} value={name} aria-invalid={nameErr || undefined} aria-describedby={nameErr ? 'who-e' : undefined} onChange={(e) => { setName(e.target.value); setNameErr(false) }} />{nameErr && <p className="err" id="who-e">{d.errors.name}</p>}</div>
        {pick('audioinput', t.mic, audio?.mediaStreamTrack.getSettings().deviceId)}
        {pick('videoinput', t.camera, video?.mediaStreamTrack.getSettings().deviceId)}
        {pick('audiooutput', t.speaker, room.getActiveDevice('audiooutput'))}
        {problem && <p className="note note--red" role="alert">{problem}</p>}
        {without
          ? <button type="button" className="btn btn--big" disabled={busy} data-busy={busy || undefined} onClick={enter}>{busy ? t.joining : t.joinWithout}</button>
          : <button className="btn btn--main btn--big" disabled={busy || asking} data-busy={busy || undefined}>{busy ? t.joining : t.join}</button>}
      </form>
    </div>
  )
}

/** a bar that moves with the voice: the quickest way to see that the right microphone is on */
function Level({ track, hint }: { track: LocalAudioTrack; hint: string }) {
  const bar = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const a = createAudioAnalyser(track, { smoothingTimeConstant: 0.6 }), timer = setInterval(() => { if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, a.calculateVolume() * 2.4)})` }, 80)
    return () => { clearInterval(timer); void a.cleanup() }
  }, [track])
  return <div className="level"><Icon name="mic" /><span className="level-bar" aria-hidden="true"><span ref={bar} /></span><p className="hint">{hint}</p></div>
}
