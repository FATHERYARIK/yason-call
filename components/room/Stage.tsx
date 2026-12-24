'use client'

import { isTrackReference, RoomAudioRenderer, useChat, useConnectionQualityIndicator, useConnectionState, useIsSpeaking, useLocalParticipant, useMediaDeviceSelect, useRemoteParticipants, useStartAudio, useTracks, VideoTrack, type TrackReferenceOrPlaceholder } from '@livekit/components-react'
import { ConnectionQuality, ConnectionState, facingModeFromLocalTrack, RoomEvent, Track, type LocalVideoTrack, type Participant, type Room } from 'livekit-client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CopyButton, Dialog, Icon, post, Select, Switch, toast, useNow, useT, type IconName } from '@/components/ui'
import type { RoomView } from './RoomApp'

const isHost = (p: Participant) => p.identity === 'host'
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((x) => [...x][0] ?? '').join('').toUpperCase() || '?'

export function Stage({ view, room }: { view: RoomView; room: Room }) {
  const d = useT(), t = d.room
  const state = useConnectionState(room), others = useRemoteParticipants(), me = useLocalParticipant(), sound = useStartAudio({ room, props: {} })
  const cams = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false }), screens = useTracks([Track.Source.ScreenShare])
  const { chatMessages, send, isSending } = useChat()
  const [panel, setPanel] = useState<'chat' | 'people' | null>(null), [devices, setDevices] = useState(false), [leaving, setLeaving] = useState(false), [swap, setSwap] = useState(false)
  const [read, setRead] = useState(0), [locked, setLocked] = useState(view.locked), box = useRef<HTMLDivElement>(null)
  const from = useRef(Date.now()), now = useNow(1), sec = now ? Math.max(0, Math.floor((now - from.current) / 1000)) : 0

  useEffect(() => { if (panel === 'chat') setRead(chatMessages.length) }, [panel, chatMessages.length])
  useAwake()
  useEffect(() => {
    const came = (p: Participant) => { toast(t.joined(p.name || '?')); chime() }, went = (p: Participant) => toast(t.gone(p.name || '?'))
    room.on(RoomEvent.ParticipantConnected, came); room.on(RoomEvent.ParticipantDisconnected, went)
    return () => { room.off(RoomEvent.ParticipantConnected, came); room.off(RoomEvent.ParticipantDisconnected, went) }
  }, [room, t])

  const media = async (kind: 'mic' | 'cam') => {
    try {
      if (kind === 'mic') await room.localParticipant.setMicrophoneEnabled(!me.isMicrophoneEnabled); else await room.localParticipant.setCameraEnabled(!me.isCameraEnabled)
    } catch (e) { toast((e as Error).name === 'NotAllowedError' ? t.denied : (e as Error).name === 'NotReadableError' ? t.busy : kind === 'mic' ? t.noMic : t.noCam, true) }
  }
  const share = async () => { try { await room.localParticipant.setScreenShareEnabled(!me.isScreenShareEnabled, { audio: true, selfBrowserSurface: 'exclude' }) } catch { /* the choice of a window was closed */ } }
  const flip = async () => {
    const track = me.cameraTrack?.track as LocalVideoTrack | undefined
    if (!track) return
    const back = facingModeFromLocalTrack(track).facingMode === 'environment'
    try { await track.restartTrack({ facingMode: back ? 'user' : 'environment', resolution: room.options.videoCaptureDefaults?.resolution }) } catch { toast(t.busy, true) }
  }
  const host = async (action: string, more: object = {}) => { const r = await post(`/api/room/${view.code}`, { action, ...more }); if (!r.ok) toast(d.errors[r.error], true); return r.ok }

  const mine = cams.find((c) => c.participant.isLocal), theirs = cams.filter((c) => !c.participant.isLocal), screen = screens.find((s) => !s.participant.isLocal) ?? screens[0]
  const pair = !screen && theirs.length === 1
  const canShare = typeof navigator.mediaDevices?.getDisplayMedia === 'function', touch = useMemo(() => matchMedia('(pointer: coarse)').matches, [])
  const unread = panel === 'chat' ? 0 : chatMessages.slice(read).filter((m) => !m.from?.isLocal).length
  const weak = useConnectionQualityIndicator({ participant: room.localParticipant }).quality, name = view.isHost ? view.title : view.host

  return (
    <div className={`rm${panel ? ' has-panel' : ''}`} ref={box}>
      <RoomAudioRenderer />
      <header className="rm-top">
        <p className="rm-title"><b>{name || t.instant}</b><span className="num">{`${sec >= 3600 ? `${Math.floor(sec / 3600)}:` : ''}${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`}</span></p>
        {(weak === ConnectionQuality.Poor || weak === ConnectionQuality.Lost) && <span className="pill pill--amber">{t.weak}</span>}
        <div className="rm-top-side">
          <button type="button" className={`ctl ctl--flat${panel === 'people' ? ' is-on' : ''}`} aria-label={`${t.people}: ${others.length + 1}`} title={t.people} aria-pressed={panel === 'people'} onClick={() => setPanel(panel === 'people' ? null : 'people')}><Icon name="people" /><span className="num">{others.length + 1}</span></button>
          <button type="button" className="ctl ctl--flat" aria-label={t.settings} title={t.settings} onClick={() => setDevices(true)}><Icon name="gear" /></button>
          {document.fullscreenEnabled && !touch && <button type="button" className="ctl ctl--flat" aria-label={t.full} title={t.full} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => null)}><Icon name="expand" /></button>}
        </div>
      </header>

      <div className="rm-main">
        {(state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) && <p className="rm-note" role="status">{t.reconnecting}</p>}
        {!sound.canPlayAudio && <button type="button" className="btn btn--main rm-sound" onClick={sound.mergedProps.onClick}><Icon name="sound" />{t.tapSound}</button>}
        {screen ? (
          <div className="rm-share">
            <div className="tile tile--screen">{screen.participant.isLocal ? <div className="pre-off"><Icon name="screen" /><p>{t.youShare}</p><button type="button" className="btn" onClick={share}>{t.shareStop}</button></div> : <><VideoTrack trackRef={screen} /><span className="tile-name">{t.sharing(screen.participant.name || '?')}</span></>}</div>
            <div className="rm-strip">{[...theirs, ...(mine ? [mine] : [])].map((c) => <Tile key={c.participant.identity} at={c} />)}</div>
          </div>
        ) : !theirs.length ? (
          <div className="rm-alone">
            <div className="empty"><h2>{view.isHost ? t.waitGuest : t.waitHost(view.host)}</h2><p>{view.isHost ? t.waitGuestText : t.waitHostText}</p>{view.isHost && <CopyButton text={view.link} label={t.copyLink} />}</div>
            {mine && <div className="rm-self"><Tile at={mine} /></div>}
          </div>
        ) : pair ? (
          <div className="rm-pair">
            <Tile at={swap && mine ? mine : theirs[0]} big />
            {mine && <button type="button" className="rm-self" aria-label={t.full} onClick={() => setSwap(!swap)}><Tile at={swap ? theirs[0] : mine} /></button>}
          </div>
        ) : <div className="rm-grid" data-n={Math.min(16, theirs.length + 1)}>{[...theirs, ...(mine ? [mine] : [])].map((c) => <Tile key={c.participant.identity} at={c} />)}</div>}
      </div>

      {panel && (
        <aside className="rm-panel" aria-label={panel === 'chat' ? t.chat : t.people}>
          <div className="dlg-head"><h2>{panel === 'chat' ? t.chat : t.people}</h2><button type="button" className="btn btn--bare btn--icon" aria-label={d.close} onClick={() => setPanel(null)}><Icon name="close" /></button></div>
          {panel === 'chat' ? <Chat messages={chatMessages} busy={isSending} onSend={send} /> : (
            <div className="dlg-body">
              <ul className="ppl">{[room.localParticipant as Participant, ...others].map((p) => <Person key={p.identity} p={p} onRemove={view.isHost && !p.isLocal ? async () => { if (window.confirm(t.removeQ(p.name || '?')) && await host('kick', { identity: p.identity })) setLocked(true) } : undefined} />)}</ul>
              {view.isHost && <Switch label={t.lock} checked={locked} onChange={async (on) => { setLocked(on); if (!(await host('lock', { on }))) setLocked(!on) }} />}
              <CopyButton text={view.link} label={t.copyLink} />
            </div>
          )}
        </aside>
      )}

      <div className="rm-bar">
        <Ctl icon={me.isMicrophoneEnabled ? 'mic' : 'micOff'} off={!me.isMicrophoneEnabled} label={me.isMicrophoneEnabled ? t.micOn : t.micOff} onClick={() => media('mic')} />
        <Ctl icon={me.isCameraEnabled ? 'video' : 'videoOff'} off={!me.isCameraEnabled} label={me.isCameraEnabled ? t.camOn : t.camOffBtn} onClick={() => media('cam')} />
        {touch && me.isCameraEnabled && <Ctl icon="flip" label={t.flip} onClick={flip} />}
        {canShare && !touch && <Ctl icon="screen" on={me.isScreenShareEnabled} label={me.isScreenShareEnabled ? t.shareStop : t.share} onClick={share} />}
        <Ctl icon="chat" on={panel === 'chat'} label={t.chat} badge={unread} onClick={() => setPanel(panel === 'chat' ? null : 'chat')} />
        <button type="button" className="ctl ctl--end" aria-label={t.leave} title={t.leave} onClick={() => (view.isHost && others.length ? setLeaving(true) : view.isHost && view.kind === 'instant' ? setLeaving(true) : void room.disconnect())}><Icon name="phone" fill /></button>
      </div>

      {devices && <Devices room={room} onClose={() => setDevices(false)} />}
      {leaving && (
        <Dialog title={t.menu} onClose={() => setLeaving(false)}>
          <button type="button" className="btn btn--red-solid btn--big" onClick={async () => { setLeaving(false); if (await host('end')) void room.disconnect() }}>{t.endAll}</button>
          <button type="button" className="btn btn--big" onClick={() => { setLeaving(false); void room.disconnect() }}>{t.leaveOnly}</button>
        </Dialog>
      )}
    </div>
  )
}

function Ctl({ icon, label, onClick, off, on, badge }: { icon: IconName; label: string; onClick: () => void; off?: boolean; on?: boolean; badge?: number }) {
  return <button type="button" className={`ctl${off ? ' is-off' : ''}${on ? ' is-on' : ''}`} aria-label={badge ? `${label}: ${badge}` : label} title={label} onClick={onClick}><Icon name={icon} />{!!badge && <span className="ctl-badge">{badge > 9 ? '9+' : badge}</span>}</button>
}

function Tile({ at, big }: { at: TrackReferenceOrPlaceholder; big?: boolean }) {
  const t = useT().room, p = at.participant, speaking = useIsSpeaking(p), video = isTrackReference(at) && !at.publication.isMuted ? at : null
  const size = video?.publication.dimensions, front = p.isLocal && (!(video?.publication.track) || facingModeFromLocalTrack(video.publication.track as LocalVideoTrack).facingMode !== 'environment')
  return (
    <div className={`tile${speaking ? ' is-speaking' : ''}${big ? ' tile--big' : ''}`}>
      {video ? <VideoTrack trackRef={video} className={`${front ? 'is-mirror' : ''}${size && size.height > size.width ? ' is-tall' : ''}`} /> : <span className="tile-face" aria-hidden="true">{initials(p.name || '?')}</span>}
      <span className="tile-name">{!p.isMicrophoneEnabled && <Icon name="micOff" />}{p.name || '?'}{p.isLocal ? ` (${t.you})` : isHost(p) && ` (${t.hostTag})`}</span>
    </div>
  )
}

function Person({ p, onRemove }: { p: Participant; onRemove?: () => void }) {
  const t = useT().room
  return (
    <li><span className="ppl-face" aria-hidden="true">{initials(p.name || '?')}</span><span className="ppl-name">{p.name || '?'}{p.isLocal ? ` (${t.you})` : isHost(p) && ` (${t.hostTag})`}</span>
      <Icon name={p.isMicrophoneEnabled ? 'mic' : 'micOff'} />
      {onRemove && <button type="button" className="btn btn--bare btn--icon btn--small" aria-label={`${t.remove}: ${p.name}`} title={t.remove} onClick={onRemove}><Icon name="close" /></button>}
    </li>
  )
}

const URL_RE = /(https?:\/\/[^\s<>"']+)/g
function Chat({ messages, busy, onSend }: { messages: { id?: string; timestamp: number; message: string; from?: Participant }[]; busy: boolean; onSend: (m: string) => Promise<unknown> }) {
  const t = useT().room, [text, setText] = useState(''), end = useRef<HTMLDivElement>(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [messages.length])
  const go = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const m = text.trim()
    if (!m || busy) return
    if (m.length > 4000) return toast(t.tooLong, true)
    setText('')
    try { await onSend(m) } catch { setText(m); toast(t.lost, true) }
  }
  return (
    <>
      <div className="dlg-body chat" role="log" aria-live="polite">
        {!messages.length && <p className="hint">{t.chatEmpty}</p>}
        {messages.map((m, i) => (
          <div key={m.id ?? i} className={`msg${m.from?.isLocal ? ' is-mine' : ''}`}>
            {messages[i - 1]?.from?.identity !== m.from?.identity && <small>{m.from?.isLocal ? t.you : m.from?.name || '?'}, {new Date(m.timestamp).toTimeString().slice(0, 5)}</small>}
            <p>{m.message.split(URL_RE).map((x, n) => (n % 2 ? <a key={n} href={x} target="_blank" rel="noopener noreferrer nofollow">{x}</a> : x))}</p>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="chat-form" onSubmit={go}>
        <textarea className="input" rows={1} placeholder={t.message} aria-label={t.message} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) void go(e) }} />
        <button className="btn btn--main btn--icon" aria-label={t.send} disabled={!text.trim() || busy}><Icon name="send" /></button>
      </form>
    </>
  )
}

function Devices({ room, onClose }: { room: Room; onClose: () => void }) {
  const t = useT().room
  return <Dialog title={t.settings} onClose={onClose}><Device room={room} kind="audioinput" label={t.mic} /><Device room={room} kind="videoinput" label={t.camera} /><Device room={room} kind="audiooutput" label={t.speaker} /></Dialog>
}
function Device({ room, kind, label }: { room: Room; kind: MediaDeviceKind; label: string }) {
  const t = useT().room, { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind, room }), list = devices.filter((x) => x.deviceId)
  if (!list.length) return kind === 'audiooutput' ? null : <div className="field"><span className="label">{label}</span><p className="hint">{kind === 'audioinput' ? t.noMic : t.noCam}</p></div>
  return <div className="field"><span className="label">{label}</span><Select label={label} value={list.some((x) => x.deviceId === activeDeviceId) ? activeDeviceId : list[0].deviceId} options={list.map((x, i) => ({ value: x.deviceId, label: x.label || `${label} ${i + 1}` }))} onChange={(id) => void setActiveMediaDevice(id).catch(() => toast(t.busy, true))} /></div>
}

/** the screen of a phone must not go dark in the middle of a call */
function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null, on = true
    const hold = async () => { if (document.visibilityState === 'visible') try { const l = await navigator.wakeLock?.request('screen'); if (on) lock = l ?? null; else void l?.release() } catch { /* not supported or low battery */ } }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => { on = false; document.removeEventListener('visibilitychange', hold); void lock?.release().catch(() => null) }
  }, [])
}
/** two soft notes when somebody comes in: the host may be looking at another tab */
function chime() {
  try {
    const a = new AudioContext(), out = a.createGain()
    out.connect(a.destination); out.gain.setValueAtTime(0.06, a.currentTime); out.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.5)
    for (const [f, at] of [[587, 0], [784, 0.12]]) { const o = a.createOscillator(); o.frequency.value = f; o.connect(out); o.start(a.currentTime + at); o.stop(a.currentTime + 0.5) }
    setTimeout(() => void a.close(), 800)
  } catch { /* no sound then */ }
}
