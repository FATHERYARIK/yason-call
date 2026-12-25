'use client'

import { isTrackReference, RoomAudioRenderer, useChat, useConnectionQualityIndicator, useConnectionState, useIsSpeaking, useLocalParticipant, useRemoteParticipants, useStartAudio, useTracks, useVisualStableUpdate } from '@livekit/components-react'
import { ConnectionQuality, ConnectionState, facingModeFromLocalTrack, RoomEvent, Track, type LocalTrackPublication, type LocalVideoTrack, type Participant, type Room } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
import { CopyButton, Dialog, Icon, post, toast, useNow, useT, type IconName } from '@/components/ui'
import type { MicState } from './Call'
import { Ctl, Face, keyWords, useAwake, useKeys, useMedia } from './bits'
import { android, forget, useWays } from './devices'
import { Chat, isHost, Panel, People } from './Panel'
import { Mini, usePip } from './pip'
import type { RoomView } from './RoomApp'
import { Sound, SoundNews, type SoundView } from './Sound'
import { chime } from './sounds'
import { Faces, Floating, Grid, Screen, Share, Tile, type Side } from './Tile'

/**
 * The call. Always dark, whatever the theme of the site: the light belongs to the faces.
 * On a wide window the buttons have a row of their own; on a phone the video takes everything and the buttons lie over it.
 */
export function Stage({ view, room, mic, onMic }: { view: RoomView; room: Room; mic: MicState; onMic: () => void }) {
  const d = useT(), t = d.room, self = room.localParticipant
  const state = useConnectionState(room), others = useRemoteParticipants(), me = useLocalParticipant(), sound = useStartAudio({ room, props: {} }), speaking = useIsSpeaking(self)
  const cams = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], { onlySubscribed: false }), screens = useTracks([Track.Source.ScreenShare])
  const { chatMessages, send, isSending } = useChat()
  const small = useMedia('(max-width: 980px), (max-height: 480px)'), touch = useMedia('(pointer: coarse)'), tall = useMedia('(orientation: portrait)'), low = useMedia('(max-height: 480px)'), full = useFull(), pip = usePip((view.isHost ? view.title : view.host) || t.instant)
  const [panel, setPanel] = useState<'chat' | 'people' | null>(null), [shut, setShut] = useState(false), [open, setOpen] = useState<'leave' | 'more' | null>(null), [snd, setSnd] = useState<SoundView | null>(null), [removing, setRemoving] = useState<Participant | null>(null)
  const [swap, setSwap] = useState(false), [quiet, setQuiet] = useState(false), [read, setRead] = useState(0), [locked, setLocked] = useState(view.locked), [met, setMet] = useState(false)
  const [spot, setSpot] = useState({ x: 1, y: 1 }), [order, setOrder] = useState<string[]>([]), [wanted, setWanted] = useState<Side>('right') // where the pictures have been put
  const from = useRef(Date.now()), main = useRef<HTMLElement>(null), opener = useRef<HTMLElement | null>(null), heard = useRef(0)

  const ways = useWays(room), voices = useVoices(room)

  useAwake()
  useEffect(() => { if (others.length) setMet(true) }, [others.length])
  useEffect(() => {
    const fresh = chatMessages.slice(heard.current).filter((m) => !m.from?.isLocal), last = fresh[fresh.length - 1]
    heard.current = chatMessages.length
    if (panel === 'chat') setRead(chatMessages.length)
    else if (last) toast(`${last.from?.name || '?'}: ${last.message.length > 80 ? `${last.message.slice(0, 80)}…` : last.message}`)
  }, [panel, chatMessages])
  useEffect(() => {
    const came = (p: Participant) => { toast(t.joined(p.name || '?')); void chime(room.getActiveDevice('audiooutput')) }, went = (p: Participant) => setTimeout(() => { if (room.state === ConnectionState.Connected) toast(t.gone(p.name || '?')) }, 400) // not when the whole call is over
    room.on(RoomEvent.ParticipantConnected, came); room.on(RoomEvent.ParticipantDisconnected, went)
    return () => { room.off(RoomEvent.ParticipantConnected, came); room.off(RoomEvent.ParticipantDisconnected, went) }
  }, [room, t])

  const media = async (kind: 'mic' | 'cam') => {
    if (kind === 'mic') { if (mic === 'asking') return; onMic() } // the browser is already asking
    try {
      if (kind === 'mic') await self.setMicrophoneEnabled(!self.isMicrophoneEnabled); else await self.setCameraEnabled(!self.isCameraEnabled)
    } catch (e) { forget(kind === 'mic' ? 'audioinput' : 'videoinput'); toast((e as Error).name === 'NotAllowedError' ? t.denied : (e as Error).name === 'NotReadableError' ? t.busy : kind === 'mic' ? t.noMic : t.noCam, true) }
  }
  useKeys({ KeyD: () => void media('mic'), KeyE: () => void media('cam') }, pip.win)
  const share = async () => { try { await self.setScreenShareEnabled(!self.isScreenShareEnabled, { audio: true, selfBrowserSurface: 'exclude' }) } catch { /* the choice of a window was closed */ } }
  // a phone has one button for it, as in any call: loud or at the ear. With headphones there is more to choose from
  const pair = ways.pair, loud = !!pair && ways.used.id === pair.loud
  const speaker = async () => { if (!pair) return setSnd({ tab: 'hear' }); const ok = await ways.pick(loud ? pair.ear : pair.loud); toast(ok ? (loud ? t.atEar : t.isLoud) : t.busy, !ok) }
  const flip = async () => {
    const track = me.cameraTrack?.track as LocalVideoTrack | undefined
    if (!track) return
    const back = facingModeFromLocalTrack(track).facingMode === 'environment'
    try { await track.restartTrack({ facingMode: back ? 'user' : 'environment', resolution: room.options.videoCaptureDefaults?.resolution }) } catch { toast(t.busy, true) }
  }
  const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => null)
  const host = async (action: string, more: object = {}) => { const r = await post(`/api/room/${view.code}`, { action, ...more }); if (!r.ok) toast(d.errors[r.error], true); return r.ok }
  const lock = async (on: boolean) => { setLocked(on); if (!(await host('lock', { on }))) setLocked(!on) }
  const asks = view.isHost && (!!others.length || view.kind === 'instant'), leave = () => (asks ? setOpen('leave') : void room.disconnect())
  const mini = () => void pip.toggle(() => main.current?.querySelector<HTMLVideoElement>('.tile--screen video') ?? main.current?.querySelector<HTMLVideoElement>('.tile.has-video:not(.is-mine) video'))
  const show = (what: 'chat' | 'people') => {
    if (panel === what && !shut) return close()
    if (!panel) opener.current = document.activeElement as HTMLElement
    setShut(false); setPanel(what)
  }
  const close = () => { setShut(true); if (!small) opener.current?.focus({ preventScroll: true }) }
  const gone = () => { setPanel(null); setShut(false); requestAnimationFrame(() => { if (document.activeElement === document.body) opener.current?.focus({ preventScroll: true }) }) }

  const mine = cams.find((c) => c.participant.isLocal), theirs = cams.filter((c) => !c.participant.isLocal), shown = screens.filter(isTrackReference).find((s) => !s.participant.isLocal)
  const photo = (p: Participant) => (isHost(p) ? view.photo : ''), tile = (c: (typeof cams)[number]) => <Tile key={c.participant.identity} at={c} photo={photo(c.participant)} />
  // the pictures in the order they have been put in; whoever has just come stands last
  const all = [...theirs, ...(mine ? [mine] : [])], place = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i }, row = all.map((c) => c.participant.identity).sort((a, b) => place(a) - place(b))
  const items = all.map((c) => ({ id: c.participant.identity, name: c.participant.isLocal ? t.you : c.participant.name || '?', at: row.indexOf(c.participant.identity), node: tile(c) }))
  const trade = (a: string, b: string) => setOrder(row.map((id) => (id === a ? b : id === b ? a : id)))
  const sides: Side[] = small && tall ? ['bottom', 'top'] : low ? ['right', 'left'] : ['right', 'left', 'top', 'bottom'], side = sides.includes(wanted) ? wanted : sides[0], few = useVisualStableUpdate(theirs, 4).slice(0, 4)
  const unread = panel === 'chat' ? 0 : chatMessages.slice(read).filter((m) => !m.from?.isLocal).length, weak = useConnectionQualityIndicator({ participant: self }).quality
  const canShare = typeof navigator.mediaDevices?.getDisplayMedia === 'function' && !touch, duo = !shown && theirs.length === 1, big = duo ? (swap && mine ? mine : theirs[0]) : mine
  const [title, text] = met ? [t.aloneAgain, t.aloneAgainText] : view.isHost ? [t.waitGuest, view.kind === 'booking' ? t.waitGuestBooked : t.waitGuestText] : [t.waitHost(view.host), t.waitHostText]
  const inert = small && !!panel && !shut, Info = small ? 'header' : 'div'

  const info = (
    <Info className="rm-info" inert={inert}>
      <div className="rm-title"><b>{(view.isHost ? view.title : view.host) || t.instant}</b><Timer from={from.current} /></div>
      {(weak === ConnectionQuality.Poor || weak === ConnectionQuality.Lost) && <span className="pill pill--amber">{t.weak}</span>}
      {small && <div className="rm-info-side">
        {touch && me.isCameraEnabled && <button type="button" className="rm-round" aria-label={t.flip} title={t.flip} onClick={flip}><Icon name="flip" /></button>}
        <button type="button" className="rm-round" aria-label={`${t.people}: ${others.length + 1}`} title={t.people} onClick={() => show('people')}><Icon name="people" /><span className="num">{others.length + 1}</span></button>
      </div>}
    </Info>
  )
  const chat = <Ctl icon="chat" on={panel === 'chat' && !shut} pressed={panel === 'chat' && !shut} label={t.chat} badge={unread} badgeText={t.chat} onClick={() => show('chat')} />
  const micBtn = <Ctl icon={me.isMicrophoneEnabled ? 'mic' : 'micOff'} off={!me.isMicrophoneEnabled} live={speaking && me.isMicrophoneEnabled} pressed={me.isMicrophoneEnabled} disabled={mic === 'asking' && !me.isMicrophoneEnabled} label={t.mic} title={`${me.isMicrophoneEnabled ? t.micOn : t.micOff} (${keyWords('D')})`} onClick={() => media('mic')} />
  const camBtn = <Ctl icon={me.isCameraEnabled ? 'video' : 'videoOff'} off={!me.isCameraEnabled} pressed={me.isCameraEnabled} label={t.camera} title={`${me.isCameraEnabled ? t.camOn : t.camOffBtn} (${keyWords('E')})`} onClick={() => media('cam')} />
  return (
    <div className={`rm dark${small ? ' is-small' : ''}${quiet && small ? ' is-quiet' : ''}`}>
      <RoomAudioRenderer key={voices} />
      {small && info}
      <main className="rm-main" ref={main} inert={inert} onClick={(e) => { if (small && touch && !(e.target as HTMLElement).closest('button')) setQuiet(!quiet) }}>
        {shown ? <Share screen={<Screen at={shown} />} items={items} sides={sides} side={side} onSide={setWanted} onSwap={trade} />
          : theirs.length > 1 ? <div className="rm-in"><Grid n={items.length}><Faces items={items} onSwap={trade} /></Grid></div>
          : big && <div className="fit fit--face">{tile(big)}</div>}
        {duo && mine && <Floating label={t.swap} hint={t.swapHint} spot={spot} onSpot={setSpot} onClick={() => setSwap(!swap)}><Tile at={swap ? theirs[0] : mine} photo={photo(swap ? theirs[0].participant : self)} /></Floating>}
        {!theirs.length && (
          <div className="rm-in rm-wait"><div className="rm-card" role="status">
            {!view.isHost && !met && <Face name={view.host || '?'} photo={view.photo} />}
            <div><h2>{title}</h2><p>{text}</p></div>
            {view.isHost && !met && <CopyButton text={view.link} label={t.copyLink} className="btn btn--main" />}
          </div></div>
        )}
        <SoundNews room={room} others={others} ready={sound.canPlayAudio && mic !== 'asking'} isHost={view.isHost} open={!!snd} onOpen={(v) => { setOpen(null); setSnd(v) }}>
          {(state === ConnectionState.Reconnecting || state === ConnectionState.SignalReconnecting) && <p className="rm-note" role="status"><span className="spin" />{t.reconnecting}</p>}
          {mic && !me.isMicrophoneEnabled && <div className="rm-note" role="status"><Icon name="micOff" /><span>{mic === 'asking' ? t.askMic : t.unheard}</span>{mic === 'none' && <button type="button" className="btn btn--main btn--small" onClick={() => media('mic')}>{t.micOff}</button>}</div>}
          {me.isScreenShareEnabled && <div className="rm-note"><Icon name="screen" /><span>{t.youShare}</span><button type="button" className="btn btn--red-solid btn--small" onClick={share}>{t.shareStop}</button></div>}
          {!sound.canPlayAudio && <button type="button" className="btn btn--main btn--big" onClick={sound.mergedProps.onClick}><Icon name="sound" />{t.tapSound}</button>}
        </SoundNews>
      </main>

      {panel && (
        <Panel title={panel === 'chat' ? t.chat : t.people} shut={shut} onClose={close} onShut={gone}>
          {panel === 'chat' ? <Chat messages={chatMessages} busy={isSending} onSend={send} />
            : <People list={[self, ...others]} photo={view.photo} link={view.link} locked={locked} onLock={view.isHost ? lock : undefined} onRemove={view.isHost ? setRemoving : undefined} />}
        </Panel>
      )}

      <footer className="rm-bar" inert={inert}>
        {!small && info}
        <div className="dock">
          {micBtn}{camBtn}
          {!small && canShare && <Ctl icon="screen" on={me.isScreenShareEnabled} pressed={me.isScreenShareEnabled} label={t.screenBtn} title={me.isScreenShareEnabled ? t.shareStop : t.share} onClick={share} />}
          {small && <Ctl icon="sound" on={loud} pressed={pair ? loud : undefined} label={pair ? t.loudBtn : t.soundBtn} title={pair ? t.loud : t.devices} onClick={speaker} />}
          {small && chat}
          {small && <Ctl icon="more" label={t.more} onClick={() => setOpen('more')} />}
          <Ctl icon="phone" end label={t.leave} onClick={leave} />
        </div>
        {!small && <div className="rm-side">
          <Ctl icon="people" on={panel === 'people' && !shut} pressed={panel === 'people' && !shut} label={`${t.people} ${others.length + 1}`} onClick={() => show('people')} />
          {chat}
          <Ctl icon="sound" label={t.soundBtn} title={t.devices} onClick={() => setSnd({ tab: 'hear' })} />
          {pip.can && <Ctl icon="pip" on={pip.on} pressed={pip.on} label={t.pip} title={t.pipTitle} onClick={mini} />}
          {document.fullscreenEnabled && <Ctl icon={full ? 'shrink' : 'expand'} label={full ? t.fullOff : t.fullBtn} title={t.full} onClick={fullScreen} />}
        </div>}
      </footer>

      {pip.win && (
        <Mini win={pip.win}>
          <main className="pip-main">
            {shown ? <Screen at={shown} bare /> : theirs.length > 1 ? <Grid n={few.length}>{few.map(tile)}</Grid> : (theirs[0] ?? mine) && <div className="fit fit--face">{tile(theirs[0] ?? mine!)}</div>}
            {!theirs.length && <p className="rm-note">{title}</p>}
          </main>
          <div className="pip-bar">
            {micBtn}{camBtn}
            <Ctl icon="phone" end label={t.leave} title={t.leave} onClick={() => { if (asks) { window.focus(); pip.close() } leave() }} />
          </div>
        </Mini>
      )}

      {snd && <Sound room={room} ways={ways} view={snd} others={others} onMic={() => media('mic')} onClose={() => setSnd(null)} />}
      {open === 'more' && (
        <Dialog title={t.more} onClose={() => setOpen(null)}>
          <div className="menu">
            <Row icon="sound" label={t.devices} onClick={() => { setOpen(null); setSnd({ tab: 'hear' }) }} />
            <Row icon="people" label={t.people} onClick={() => { setOpen(null); show('people') }} />
            {canShare && <Row icon="screen" label={me.isScreenShareEnabled ? t.shareStop : t.share} onClick={() => { setOpen(null); void share() }} />}
            {pip.can && <Row icon="pip" label={pip.on ? t.pipOff : t.pipRow} onClick={() => { setOpen(null); mini() }} />}
            {document.fullscreenEnabled && <Row icon={full ? 'shrink' : 'expand'} label={full ? t.fullOff : t.full} onClick={() => { setOpen(null); void fullScreen() }} />}
            <CopyButton text={view.link} label={t.copyLink} className="menu-row" />
          </div>
        </Dialog>
      )}
      {open === 'leave' && (
        <Dialog title={t.leaveTitle} onClose={() => setOpen(null)}>
          {!!others.length && <p className="muted">{t.leaveText}</p>}
          <div className="stack">
            <button type="button" className="btn btn--red-solid btn--big" onClick={async () => { setOpen(null); if (await host('end')) void room.disconnect() }}>{t.endAll}</button>
            <button type="button" className="btn btn--big" onClick={() => { setOpen(null); void room.disconnect() }}>{t.leaveOnly}</button>
          </div>
        </Dialog>
      )}
      {removing && (
        <Dialog title={t.removeQ(removing.name || '?')} onClose={() => setRemoving(null)}>
          <p className="muted">{t.removeText}</p>
          <div className="stack"><button type="button" className="btn btn--red-solid btn--big" onClick={async () => { const p = removing; setRemoving(null); if (await host('kick', { identity: p.identity })) setLocked(true) }}>{t.remove}</button></div>
        </Dialog>
      )}
    </div>
  )
}

const Row = ({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) => <button type="button" className="menu-row" onClick={onClick}><Icon name={icon} /><span>{label}</span></button>

/** on its own: the rest of the room is not drawn again every second */
function Timer({ from }: { from: number }) {
  const now = useNow(1), s = now ? Math.max(0, Math.floor((now - from) / 1000)) : 0, two = (n: number) => String(n).padStart(2, '0')
  return <span className="num">{`${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`}</span>
}

/**
 * Android settles where a sound is heard when it starts. The voices that began before the microphone was allowed would stay
 * on the old way and may not be heard at all, so they are started anew: when the microphone comes and when it is changed.
 */
function useVoices(room: Room) {
  const [n, set] = useState(0)
  useEffect(() => {
    if (!android()) return
    let wait: ReturnType<typeof setTimeout>
    const anew = () => { clearTimeout(wait); wait = setTimeout(() => set((x) => x + 1), 400) }
    const came = (p: LocalTrackPublication) => { if (p.source === Track.Source.Microphone) anew() }, changed = (kind: MediaDeviceKind) => { if (kind === 'audioinput') anew() }
    room.on(RoomEvent.LocalTrackPublished, came); room.on(RoomEvent.ActiveDeviceChanged, changed)
    return () => { clearTimeout(wait); room.off(RoomEvent.LocalTrackPublished, came); room.off(RoomEvent.ActiveDeviceChanged, changed) }
  }, [room])
  return n
}

function useFull() {
  const [on, set] = useState(false)
  useEffect(() => { const see = () => set(document.fullscreenElement === document.documentElement); document.addEventListener('fullscreenchange', see); return () => document.removeEventListener('fullscreenchange', see) }, [])
  return on
}
