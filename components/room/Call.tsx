'use client'

import { RoomContext } from '@livekit/components-react'
import { DisconnectReason, isBrowserSupported, Room, RoomEvent, ScreenSharePresets, VideoPresets, type LocalAudioTrack, type LocalVideoTrack } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
import { Shell } from '@/components/Shell'
import { Icon, post, useLang, useT } from '@/components/ui'
import type { BrandView } from '@/lib/page'
import type { ErrorCode, ThemeChoice } from '@/lib/types'
import { Prejoin } from './Prejoin'
import type { RoomView } from './RoomApp'
import { Stage } from './Stage'

/** a random name of this tab: after a reload it is the same person, in another tab another one */
function deviceId() {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')
  try { const had = sessionStorage.getItem('call-device'); if (had) return had; const id = make(); sessionStorage.setItem('call-device', id); return id } catch { return make() }
}
export type Media = { video: LocalVideoTrack | null; audio: LocalAudioTrack | null }
type Over = 'left' | 'ended' | 'removed' | 'elsewhere' | 'lost'

export default function Call({ view, brand, theme }: { view: RoomView; brand: BrandView; theme: ThemeChoice }) {
  const d = useT(), t = d.room, lang = useLang()
  const [room] = useState(() => new Room({
    adaptiveStream: true, dynacast: true, // nobody is sent a bigger picture than they look at
    videoCaptureDefaults: { resolution: VideoPresets.h720.resolution, facingMode: 'user' },
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    publishDefaults: { simulcast: true, screenShareEncoding: ScreenSharePresets.h1080fps15.encoding },
  }))
  const [step, setStep] = useState<'pre' | 'in' | 'over'>('pre'), [over, setOver] = useState<Over>('left'), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false)
  const inside = useRef(false), device = useRef('')

  useEffect(() => {
    const gone = (why?: DisconnectReason) => {
      if (!inside.current) return
      inside.current = false
      setOver(why === DisconnectReason.CLIENT_INITIATED ? 'left' : why === DisconnectReason.ROOM_DELETED || why === DisconnectReason.ROOM_CLOSED ? 'ended' : why === DisconnectReason.PARTICIPANT_REMOVED ? 'removed' : why === DisconnectReason.DUPLICATE_IDENTITY ? 'elsewhere' : 'lost')
      setStep('over')
    }
    room.on(RoomEvent.Disconnected, gone)
    return () => { room.off(RoomEvent.Disconnected, gone); void room.disconnect() }
  }, [room])

  async function join(name: string, media: Media) {
    setBusy(true); setProblem('')
    void room.startAudio().catch(() => null) // inside the click: later the browser would not let the sound play
    const r = await post<{ token: string; url: string }>(`/api/room/${view.code}`, { action: 'enter', name, device: (device.current ||= deviceId()) })
    if (!r.ok) { setBusy(false); setProblem(d.errors[r.error as ErrorCode]); return }
    try {
      await room.connect(r.data.url, r.data.token, { peerConnectionTimeout: 15_000, websocketTimeout: 12_000 })
      inside.current = true
      setStep('in')
      for (const track of [media.audio, media.video]) if (track) await room.localParticipant.publishTrack(track).catch((e) => console.warn(e))
    } catch (e) {
      console.warn(e)
      void room.disconnect()
      setProblem(`${t.failed}. ${t.failedText}`)
    }
    setBusy(false)
  }

  if (step === 'in') return <RoomContext.Provider value={room}><Stage view={view} room={room} /></RoomContext.Provider>
  if (!isBrowserSupported()) return <Shell brand={brand} lang={lang} theme={theme}><div className="card my"><h1>{t.failed}</h1><p>{t.unsupported}</p></div></Shell>
  if (step === 'over') {
    const [title, text] = { left: [t.left, ''], ended: [t.ended, t.endedText], removed: [d.errors.removed, t.endedText], elsewhere: [t.you2, ''], lost: [t.lost, t.failedText] }[over]
    return (
      <Shell brand={brand} lang={lang} theme={theme}>
        <div className="card my">
          <span className="my-mark"><Icon name={over === 'lost' ? 'warn' : 'phone'} /></span>
          <h1>{title}</h1>{text && <p>{text}</p>}
          <div className="acts">
            {(over === 'left' || over === 'lost' || over === 'elsewhere') && <button type="button" className="btn btn--main" onClick={() => setStep('pre')}>{t.rejoin}</button>}
            {view.card && <a className="btn" href={view.card}>{t.toCard}</a>}
          </div>
        </div>
      </Shell>
    )
  }
  return <Shell brand={brand} lang={lang} theme={theme}><Prejoin view={view} room={room} busy={busy} problem={problem} onJoin={join} /></Shell>
}
