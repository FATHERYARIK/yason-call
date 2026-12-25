'use client'

/** "I cannot hear you": everything that helps with it. Big rows, one question at a time, and the other side can be asked. */
import { useLocalParticipant } from '@livekit/components-react'
import { RoomEvent, type LocalAudioTrack, type Participant, type Room } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
import { Dialog, Icon, toast, useT } from '@/components/ui'
import { chromeLink, oddBrowser, type Choice } from '@/lib/devices'
import { keep, kept, useDevice, type Device, type Ways } from './devices'
import { hushRing, ring, useLevel } from './sounds'

export type SoundTab = 'hear' | 'speak' | 'see'
export type SoundView = { tab: SoundTab; /** begin the test at once */ test?: boolean }

// ── what the two sides tell each other ──
type Word = 'ask' | 'yes' | 'no' | 'mic'
const WORDS = ['ask', 'yes', 'no', 'mic']
/** "do you hear me", "I do", "I do not", "my sound works, it is your microphone" */
export const tell = (room: Room, word: Word, to?: string) => room.localParticipant.publishData(new TextEncoder().encode(word), { reliable: true, topic: 'sound', ...(to && { destinationIdentities: [to] }) }).then(() => true, () => false)

const useNames = () => { const t = useT().room; return (c: Choice | undefined) => (c?.route ? t.routes[c.route] : c?.name || t.oneDevice) }

function Rows({ title, name, list, used, onPick }: { title: string; name: string; list: Choice[]; used: string; onPick: (id: string) => void }) {
  const t = useT().room, call = useNames()
  return (
    <fieldset className="devs">
      <legend className="label">{title}</legend>
      {list.map((c) => {
        const note = c.route === 'ear' ? t.earNote : c.route === 'bluetooth' ? t.blueNote : c.note
        // a click also on the row in use: it plays the test there once more
        return <label key={c.id} className="dev"><input type="radio" name={name} checked={c.id === used} onChange={() => null} onClick={() => onPick(c.id)} /><Icon name={name === 'mic' && !c.route ? 'mic' : name === 'cam' ? 'video' : c.icon} /><span><b>{call(c)}</b>{note && <small>{note}</small>}</span><Icon name="check" /></label>
      })}
    </fieldset>
  )
}

/** The sound here: a bell on one device after another until it is heard. */
function Hear({ room, ways, test, other }: { room: Room; ways: Ways; test?: boolean; other?: Participant }) {
  const t = useT().room, call = useNames(), [step, setStep] = useState<'idle' | 'ask' | 'good' | 'none'>('idle'), [told, setTold] = useState(false)
  const tried = useRef<string[]>([]), auto = useRef(test), turn = useRef(0), { list, used, byMic } = ways, phone = matchMedia('(pointer: coarse)').matches, odd = oddBrowser(navigator.userAgent)
  useEffect(() => hushRing, [])
  const play = async (id: string) => {
    const mine = ++turn.current
    hushRing(); setStep('ask'); setTold(false)
    if (id) tried.current = [...tried.current.filter((x) => x !== id), id]
    if (id && (id !== used.id || !used.sure)) {
      if (!(await ways.pick(id))) toast(t.busy, true)
      if (byMic) await new Promise((r) => setTimeout(r, 600)) // the phone needs a moment to go over
    }
    if (mine === turn.current) await ring(byMic ? '' : id)
  }
  const first = () => { tried.current = []; void play(used.id || list[0]?.id || '') }
  const next = () => {
    const c = list.find((x) => !tried.current.includes(x.id))
    if (c) return void play(c.id)
    turn.current++; hushRing(); setStep('none')
    if (list.length > 1 && tried.current[0] !== used.id) void ways.pick(tried.current[0]) // back to where it was
  }
  // opened by "I cannot hear": the list of devices comes a moment later than the window
  const go = useRef(first), n = list.length
  useEffect(() => { go.current = first })
  useEffect(() => {
    if (!auto.current) return
    const w = setTimeout(() => { if (auto.current) { auto.current = false; go.current() } }, n ? 60 : 700)
    return () => clearTimeout(w)
  }, [n])
  const at = list.find((c) => c.id === used.id)
  return (
    <>
      <div className="chk" aria-live="polite">
        {step === 'idle' && <><p>{t.testHint}</p><button type="button" className="btn btn--main btn--big" onClick={first}><Icon name="sound" />{t.testSound}</button></>}
        {step === 'ask' && <>
          <div><h3>{t.hearBell}</h3><p>{list.length > 1 && at ? t.playsAt(call(at)) : phone ? t.volume : t.volumePc}</p>{list.length > 1 && phone && <p>{t.volume}</p>}</div>
          <div className="chk-two"><button type="button" className="btn btn--main btn--big" onClick={() => { turn.current++; hushRing(); keep('call-heard', '1'); setStep('good') }}>{t.yesHear}</button><button type="button" className="btn btn--big" onClick={next}>{t.noHear}</button></div>
        </>}
        {step === 'good' && <>
          <div><h3 className="is-good"><Icon name="check" />{t.soundGood}</h3>{other && <p>{t.soundGoodText}</p>}</div>
          {other && <button type="button" className="btn" disabled={told} onClick={async () => setTold(await tell(room, 'mic', other.identity))}>{told ? t.told : t.tellThem}</button>}
        </>}
        {step === 'none' && <>
          <div className="chk-tips"><h3>{t.nowhere}</h3><ul><li>{phone ? t.volume : t.volumePc}</li><li>{t.blueOff}</li>{odd && <li>{t.useChrome}</li>}</ul></div>
          <div className="chk-two">{odd && <a className="btn btn--main btn--big" href={chromeLink(location.href)} onClick={() => void room.disconnect()}>{t.openChrome}</a>}<button type="button" className="btn btn--big" onClick={first}>{t.again}</button></div>
        </>}
      </div>
      {list.length > 1 ? <Rows title={t.where} name="out" list={list} used={used.id} onPick={(id) => void play(id)} /> : <p className="hint">{t.noChoice}</p>}
    </>
  )
}

/** The microphone: a bar that moves with the voice says more than any name of a device. */
function Speak({ room, mics, others, onMic }: { room: Room; mics: Device; others: number; onMic: () => Promise<void> }) {
  const t = useT().room, me = useLocalParticipant(), on = me.isMicrophoneEnabled, [state, setState] = useState<'wait' | 'good' | 'silent'>('wait'), [asked, setAsked] = useState(false), [failed, setFailed] = useState(false)
  const bar = useRef<HTMLSpanElement>(null), from = useRef(Date.now()), hits = useRef(0), tried = useRef<string[]>([]), { list, used } = mics
  useLevel(me.microphoneTrack?.track as LocalAudioTrack | undefined, on, (p) => {
    if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, Math.sqrt(p) * 1.15).toFixed(3)})`
    if (p > 0.03) { if (++hits.current > 2) setState('good') } else if (Date.now() - from.current > 6000) setState((s) => (s === 'wait' ? 'silent' : s))
  })
  const pick = async (id: string) => {
    tried.current = [...tried.current.filter((x) => x !== id), id]
    if (id !== used.id || !used.sure) { if (!(await mics.pick(id))) toast(t.busy, true) }
    from.current = Date.now(); hits.current = 0; setState('wait'); setAsked(false)
  }
  const next = () => { if (!tried.current.length) tried.current = [used.id]; let c = list.find((x) => !tried.current.includes(x.id)); if (!c) { tried.current = [used.id]; c = list.find((x) => x.id !== used.id) } if (c) void pick(c.id) }
  return (
    <>
      <div className="chk" aria-live="polite">
        {!on ? <><div><h3>{t.micIsOff1}</h3><p>{failed ? t.deniedText : t.unheard}</p></div><button type="button" className="btn btn--main btn--big" onClick={async () => { await onMic(); from.current = Date.now(); setFailed(!room.localParticipant.isMicrophoneEnabled) }}><Icon name="mic" />{t.micOff}</button></> : <>
          <div><h3 className={state === 'good' ? 'is-good' : ''}>{state === 'good' && <Icon name="check" />}{state === 'good' ? t.micGood : state === 'silent' ? t.micSilent : t.saySome}</h3><p>{state === 'good' ? t.micGoodText : state === 'silent' ? (list.length > 1 ? t.micSilentText : t.micSilentOne) : t.barMoves}</p></div>
          <span className={`lvl${state === 'good' ? ' is-good' : ''}`} aria-hidden="true"><span ref={bar} /></span>
          {state === 'silent' && list.length > 1 && <button type="button" className="btn btn--main btn--big" onClick={next}>{t.nextMic}</button>}
          {state === 'good' && others > 0 && <button type="button" className="btn" disabled={asked} onClick={async () => setAsked(await tell(room, 'ask'))}>{asked ? t.asked : t.askThem}</button>}
        </>}
      </div>
      {list.length > 1 ? <Rows title={t.whichMic} name="mic" list={list} used={used.id} onPick={(id) => void pick(id)} /> : !list.length && <p className="hint">{t.noMic}</p>}
    </>
  )
}

function See({ room }: { room: Room }) {
  const t = useT().room, cams = useDevice(room, 'videoinput')
  if (!cams.list.length) return <p className="hint">{t.noCam}</p>
  return <Rows title={t.whichCam} name="cam" list={cams.list} used={cams.used.id} onPick={async (id) => { if (id !== cams.used.id && !(await cams.pick(id))) toast(t.busy, true) }} />
}

export function Sound({ room, ways, view, others, onMic, onClose }: { room: Room; ways: Ways; view: SoundView; others: Participant[]; onMic: () => Promise<void>; onClose: () => void }) {
  const t = useT().room, [tab, setTab] = useState(view.tab)
  return (
    <Dialog title={t.devices} onClose={onClose}>
      <div className="seg snd-tabs" role="group" aria-label={t.devices}>{([['hear', 'sound', t.soundBtn], ['speak', 'mic', t.mic], ['see', 'video', t.camera]] as const).map(([k, icon, label]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}><Icon name={icon} />{label}</button>)}</div>
      {tab === 'hear' ? <Hear room={room} ways={ways} test={view.test && view.tab === 'hear'} other={others.length === 1 ? others[0] : undefined} /> : tab === 'speak' ? <Speak room={room} mics={ways.mics} others={others.length} onMic={onMic} /> : <See room={room} />}
    </Dialog>
  )
}

/**
 * The news over the video (`children`) and the hints about the sound. A guest is asked once, on the first call from this device, whether the others are heard; the
 * other side can ask the same at any time; and a microphone that gives nothing at all is noticed without anybody asking.
 */
export function SoundNews({ room, others, ready, isHost, open, onOpen, children }: { room: Room; others: Participant[]; ready: boolean; isHost: boolean; open: boolean; onOpen: (v: SoundView) => void; children: React.ReactNode }) {
  const t = useT().room, me = useLocalParticipant(), [ask, setAsk] = useState<{ id: string; name: string } | null>(null), [blame, setBlame] = useState(''), [mute, setMute] = useState(false)
  const last = useRef(new Map<string, number>()), asked = useRef(false), talk = others.some((p) => p.isMicrophoneEnabled), track = me.microphoneTrack?.track as LocalAudioTrack | undefined, listen = me.isMicrophoneEnabled && !!others.length && !open
  useEffect(() => {
    const on = (data: Uint8Array, p?: Participant, _kind?: unknown, topic?: string) => {
      if (topic !== 'sound' || !p || data.length > 8) return
      const word = new TextDecoder().decode(data), key = p.identity + word, name = p.name || '?'
      if (!WORDS.includes(word) || Date.now() - (last.current.get(key) ?? 0) < 3000) return
      last.current.set(key, Date.now())
      if (word === 'ask') setAsk({ id: p.identity, name }); else if (word === 'mic') setBlame(name); else toast(word === 'yes' ? t.hearsYou(name) : t.hearsNot(name))
    }
    room.on(RoomEvent.DataReceived, on)
    return () => { room.off(RoomEvent.DataReceived, on) }
  }, [room, t])
  useEffect(() => {
    if (isHost || !talk || !ready || asked.current || kept('call-heard')) return
    const a = setTimeout(() => { asked.current = true; setAsk((x) => x ?? { id: '', name: '' }) }, 5000)
    return () => clearTimeout(a)
  }, [isHost, talk, ready])
  // nobody has answered: all is well, then
  useEffect(() => { if (!ask || ask.id) return; const w = setTimeout(() => setAsk(null), 40_000); return () => clearTimeout(w) }, [ask])
  useEffect(() => { if (!others.length) { setAsk((x) => { if (x && !x.id) asked.current = false; return null }); setBlame('') } }, [others.length])
  // Not quiet, dead: even a silent room gives a little more than this. The first sound ends the watch.
  const from = useRef(0), alive = useRef(''), id = track?.mediaStreamTrack.id ?? ''
  useEffect(() => { from.current = Date.now(); setMute(false) }, [listen, id])
  useLevel(track, listen && alive.current !== id, (p) => { if (alive.current === id) return; if (p > 0.0004) { alive.current = id; setMute(false) } else if (Date.now() - from.current > 15_000) setMute(true) })
  const answer = (yes: boolean) => {
    if (yes) keep('call-heard', '1')
    const to = ask?.id || (others.length === 1 ? others[0].identity : '')
    if (to && (ask?.id || !yes)) void tell(room, yes ? 'yes' : 'no', to)
    setAsk(null)
    if (!yes) onOpen({ tab: 'hear', test: true })
  }
  const card = ask && !open && (ask.id || others.length === 1) && <div className="rm-ask"><b role="alert">{ask.name ? t.asksYou(ask.name) : t.firstAsk}</b><div className="chk-two"><button type="button" className="btn btn--main btn--big" onClick={() => answer(true)}>{t.yesHear}</button><button type="button" className="btn btn--big" onClick={() => answer(false)}>{t.noHear}</button></div></div>
  return (
    <>
      {card}
      <div className="rm-news">
        {children}
        {blame && !open && <div className="rm-note" role="status"><Icon name="mic" /><span>{t.yourMic(blame)}</span><button type="button" className="btn btn--main btn--small" onClick={() => { setBlame(''); onOpen({ tab: 'speak' }) }}>{t.check}</button></div>}
        {mute && !blame && !open && <div className="rm-note" role="status"><Icon name="mic" /><span>{t.micDead}</span><button type="button" className="btn btn--main btn--small" onClick={() => onOpen({ tab: 'speak' })}>{t.check}</button></div>}
      </div>
    </>
  )
}
