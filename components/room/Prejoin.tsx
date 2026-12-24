'use client'

import { createAudioAnalyser, createLocalAudioTrack, createLocalTracks, createLocalVideoTrack, LocalAudioTrack, LocalVideoTrack, MediaDeviceFailure, type Room } from 'livekit-client'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog, Icon, Select, useLang, useNow, useT } from '@/components/ui'
import { inWords, shortWords } from '@/lib/time'
import { LIMITS } from '@/lib/types'
import { Ctl, Face, useMedia } from './bits'
import type { Media } from './Call'
import type { RoomView } from './RoomApp'

type Trouble = 'denied' | 'busy' | 'none' | ''
const trouble = (e: unknown): Trouble => { const f = MediaDeviceFailure.getFailure(e); return f === MediaDeviceFailure.PermissionDenied ? 'denied' : f === MediaDeviceFailure.DeviceInUse ? 'busy' : 'none' }

/** Before the call: a look at oneself, a check of the microphone, the name. The tracks opened here go into the call. */
export function Prejoin({ view, room, busy, problem, onJoin }: { view: RoomView; room: Room; busy: boolean; problem: string; onJoin: (name: string, media: Media) => void }) {
  const d = useT(), t = d.room, lang = useLang(), now = useNow(20), router = useRouter(), small = useMedia('(max-width: 900px)')
  const [name, setName] = useState(''), [nameErr, setNameErr] = useState(false), [setup, setSetup] = useState(false)
  const [video, setVideo] = useState<LocalVideoTrack | null>(null), [audio, setAudio] = useState<LocalAudioTrack | null>(null)
  const [known, setKnown] = useState(false), [asked, setAsked] = useState(false), [asking, setAsking] = useState(false), [bad, setBad] = useState<Trouble>(''), [list, setList] = useState<MediaDeviceInfo[]>([])
  const el = useRef<HTMLVideoElement>(null), input = useRef<HTMLInputElement>(null), joined = useRef(false), media = useRef<Media>({ video: null, audio: null })
  media.current = { video, audio }

  useEffect(() => { try { setName(view.isHost ? view.host : localStorage.getItem('call-name') ?? '') } catch { /* blocked storage */ } }, [view.isHost, view.host])
  // tracks that did not go into a call are switched off, or the camera's light would stay on
  useEffect(() => () => { if (!joined.current) { media.current.video?.stop(); media.current.audio?.stop() } }, [])
  useEffect(() => { const v = el.current; if (!video || !v) return; video.attach(v); return () => { video.detach(v) } }, [video])
  // who is already inside changes while the page is open
  useEffect(() => { const s = setInterval(() => { if (document.visibilityState === 'visible') router.refresh() }, 10_000); return () => clearInterval(s) }, [router])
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
    const cur = kind === 'video' ? video : audio
    if (cur) { cur.stop(); if (kind === 'video') setVideo(null); else setAudio(null); return }
    try {
      if (kind === 'video') setVideo(await createLocalVideoTrack({ ...room.options.videoCaptureDefaults })); else setAudio(await createLocalAudioTrack({ ...room.options.audioCaptureDefaults }))
      setBad(''); void look()
    } catch (e) { setBad(trouble(e)) }
  }
  async function choose(kind: MediaDeviceKind, id: string) {
    await room.switchActiveDevice(kind, id).catch(() => null)
    try { if (kind === 'videoinput') await video?.setDeviceId(id); if (kind === 'audioinput') await audio?.setDeviceId(id) } catch (e) { setBad(trouble(e)) }
    void look(); setTick((n) => n + 1)
  }
  const [, setTick] = useState(0)
  // nobody gets in unseen and unheard by mistake: Enter first asks for the camera, going in without it is a button of its own
  const fresh = known && !asked && !asking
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
    return some.length < 2 ? null : <div className="field" key={kind}><span className="label">{label}</span><Select label={label} value={some.some((x) => x.deviceId === current) ? current! : some[0].deviceId} options={some.map((x) => ({ value: x.deviceId, label: x.label }))} onChange={(id) => choose(kind, id)} /></div>
  }
  const picks = [pick('audioinput', t.mic, audio?.mediaStreamTrack.getSettings().deviceId), pick('videoinput', t.camera, video?.mediaStreamTrack.getSettings().deviceId), pick('audiooutput', t.speaker, room.getActiveDevice('audiooutput'))].filter(Boolean)
  const { host, guests } = view.inside, here = view.isHost ? guests > 0 : host || guests > 0
  return (
    <div className="pre">
      <div className="pre-view">
        <div className={`tile dark pre-tile${video ? ' has-video' : ''}`}>
          {video ? <video ref={el} className="is-mirror" autoPlay muted playsInline />
            : fresh ? <div className="pre-off"><h2>{t.enableTitle}</h2><p>{t.enableText}</p><button type="button" className="btn btn--main" onClick={ask}><Icon name="video" />{t.enable}</button></div>
            : asking ? <div className="pre-off" role="status"><span className="spin" /><p>{t.asking}</p></div>
            : bad ? <div className="pre-off" role="alert"><Icon name="warn" />{bad === 'denied' ? <><h2>{t.denied}</h2><p>{t.deniedText}</p></> : <p>{bad === 'busy' ? t.busy : t.noDevices}</p>}</div>
            : asked && <div className="pre-off"><Face name={name} photo={view.isHost ? view.photo : ''} /><p>{t.camOff}</p></div>}
          {audio && <Level key={audio.mediaStreamTrack.id} track={audio} />}
          {asked && !asking && <div className="dock">
            <Ctl icon={audio ? 'mic' : 'micOff'} off={!audio} pressed={!!audio} label={t.mic} title={audio ? t.micOn : t.micOff} onClick={() => toggle('audio')} />
            <Ctl icon={video ? 'video' : 'videoOff'} off={!video} pressed={!!video} label={t.camera} title={video ? t.camOn : t.camOffBtn} onClick={() => toggle('video')} />
            {small && !!picks.length && <Ctl icon="gear" label={t.settings} title={t.devices} onClick={() => setSetup(true)} />}
          </div>}
        </div>
        {!small && !!picks.length && <div className="pre-devs">{picks}</div>}
      </div>
      <form className="pre-form" onSubmit={submit} noValidate>
        <div className="pre-head">
          {!view.isHost && view.host && <div className="pre-who"><Face name={view.host} photo={view.photo} /><div><b>{view.host}</b><span>{t.hostTag}</span></div></div>}
          <h1>{view.title || t.ready}</h1>
          <ul className="pre-facts">
            {view.kind === 'booking' && now && <li><Icon name="clock" /><span>{shortWords(new Date(view.startsAt), Intl.DateTimeFormat().resolvedOptions().timeZone, lang)}{view.startsAt > now && <span className="muted">, {inWords(view.startsAt - now, lang)}</span>}</span></li>}
            <li className={here ? 'is-here' : ''}><Icon name="people" /><span role="status">{!here ? t.nobodyIn : view.isHost ? t.guestsIn : host ? t.hostIn(view.host) : t.someIn}</span></li>
          </ul>
        </div>
        <div className="field"><label htmlFor="who">{t.yourName}</label><input ref={input} id="who" className="input" autoComplete="name" enterKeyHint="go" maxLength={LIMITS.name} value={name} aria-invalid={nameErr || undefined} aria-describedby={nameErr ? 'who-e' : undefined} onChange={(e) => { setName(e.target.value); setNameErr(false) }} />{nameErr && <p className="err" id="who-e">{d.errors.name}</p>}</div>
        {problem && <p className="note note--red" role="alert">{problem}</p>}
        {fresh
          ? <button type="button" className="btn btn--big" disabled={busy} data-busy={busy || undefined} onClick={enter}>{busy ? t.joining : t.joinWithout}</button>
          : <button className="btn btn--main btn--big" disabled={busy || asking || !known} data-busy={busy || undefined}>{busy ? t.joining : t.join}</button>}
      </form>
      {setup && <Dialog title={t.devices} onClose={() => setSetup(false)}>{picks}</Dialog>}
    </div>
  )
}

/** Bars that move with the voice: the quickest way to see that the right microphone is on. */
function Level({ track }: { track: LocalAudioTrack }) {
  const t = useT().room, bars = useRef<HTMLSpanElement>(null), [heard, setHeard] = useState(false)
  useEffect(() => {
    const a = createAudioAnalyser(track, { smoothingTimeConstant: 0.6 })
    let loud = 0
    const timer = setInterval(() => {
      const v = Math.min(1, a.calculateVolume() * 2.4)
      bars.current?.style.setProperty('--v', v.toFixed(2))
      if (v > 0.12 && ++loud === 4) setHeard(true) // a voice, not a single knock
    }, 80)
    return () => { clearInterval(timer); void a.cleanup() }
  }, [track])
  return <div className={`level${heard ? ' is-heard' : ''}`}><span className="level-bars" ref={bars} aria-hidden="true"><i /><i /><i /></span><span role="status">{heard ? t.heard : t.check}</span></div>
}
