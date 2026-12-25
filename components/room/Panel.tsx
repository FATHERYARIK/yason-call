'use client'

import { useMediaDeviceSelect } from '@livekit/components-react'
import type { Participant, Room } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'
import { CopyButton, Dialog, Icon, Select, Switch, toast, useT } from '@/components/ui'
import { clock } from '@/lib/time'
import { Face, useAboveKeyboard } from './bits'

export const isHost = (p: Participant) => p.identity === 'host'

/** The chat or the list of people: a column next to the video, on a phone the whole screen. */
export function Panel({ title, shut, onClose, onShut, children }: { title: string; shut: boolean; onClose: () => void; onShut: () => void; children: React.ReactNode }) {
  const d = useT(), ref = useRef<HTMLElement>(null)
  useAboveKeyboard(ref)
  useEffect(() => { if (!ref.current!.contains(document.activeElement)) ref.current!.focus({ preventScroll: true }) }, [])
  return (
    <aside ref={ref} tabIndex={-1} className={`rm-panel${shut ? ' is-shut' : ''}`} aria-label={title} onKeyDown={(e) => { if (e.key === 'Escape') onClose() }} onAnimationEnd={(e) => { if (shut && e.target === e.currentTarget) onShut() }}>
      <div className="dlg-head"><h2>{title}</h2><button type="button" className="btn btn--bare btn--icon" aria-label={d.close} onClick={onClose}><Icon name="close" /></button></div>
      {children}
    </aside>
  )
}

export function People({ list, photo, link, locked, onLock, onRemove }: { list: Participant[]; photo: string; link: string; locked: boolean; onLock?: (on: boolean) => void; onRemove?: (p: Participant) => void }) {
  const t = useT().room
  return (
    <div className="dlg-body">
      <ul className="ppl">{list.map((p) => {
        const name = p.name || '?', tag = [p.isLocal && t.you, isHost(p) && t.hostTag].filter(Boolean).join(', ')
        return (
          <li key={p.identity}>
            <Face name={name} photo={isHost(p) ? photo : ''} />
            <span className="ppl-name"><b>{name}</b>{tag && <small>{tag}</small>}</span>
            <Icon name={p.isMicrophoneEnabled ? 'mic' : 'micOff'} />{!p.isMicrophoneEnabled && <span className="sr">{t.mutedTag}</span>}
            {onRemove && !p.isLocal && <button type="button" className="btn btn--bare btn--icon btn--small" aria-label={`${t.remove}: ${name}`} title={t.remove} onClick={() => onRemove(p)}><Icon name="close" /></button>}
          </li>
        )
      })}</ul>
      {onLock && <Switch label={t.lock} checked={locked} onChange={onLock} />}
      <CopyButton text={link} label={t.copyLink} />
    </div>
  )
}

const URL_RE = /(https?:\/\/[^\s<>"']+)/g
export type Message = { id?: string; timestamp: number; message: string; from?: Participant }
export function Chat({ messages, busy, onSend }: { messages: Message[]; busy: boolean; onSend: (m: string) => Promise<unknown> }) {
  const t = useT().room, [text, setText] = useState(''), log = useRef<HTMLDivElement>(null), field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { const el = log.current!; el.scrollTop = el.scrollHeight }, [messages.length])
  // on a phone the keyboard would cover what has just been opened to be read
  useEffect(() => { if (matchMedia('(pointer: fine)').matches) field.current?.focus({ preventScroll: true }) }, [])
  const go = async (e?: React.SyntheticEvent) => {
    e?.preventDefault()
    const m = text.trim()
    if (!m || busy) return
    if (m.length > 4000) return toast(t.tooLong, true)
    setText('')
    try { await onSend(m) } catch { setText(m); toast(t.lost, true) }
  }
  return (
    <>
      <div className="dlg-body chat" role="log" aria-live="polite" ref={log} tabIndex={0} aria-label={t.chat}>
        {!messages.length && <div className="chat-none"><Icon name="chat" /><p>{t.chatEmpty}</p></div>}
        {messages.map((m, i) => (
          <div key={m.id ?? i} className={`msg${m.from?.isLocal ? ' is-mine' : ''}`}>
            {messages[i - 1]?.from?.identity !== m.from?.identity && <small>{m.from?.isLocal ? t.you : m.from?.name || '?'}, {clock(new Date(m.timestamp).toTimeString().slice(0, 5))}</small>}
            <p>{m.message.split(URL_RE).map((x, n) => (n % 2 ? <a key={n} href={x} target="_blank" rel="noopener noreferrer nofollow">{x}</a> : x))}</p>
          </div>
        ))}
      </div>
      <form className="chat-form" onSubmit={go}>
        <textarea ref={field} className="input" rows={1} placeholder={t.message} aria-label={t.message} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer: fine)').matches) void go(e) }} />
        <button className="btn btn--main btn--icon" aria-label={t.send} disabled={!text.trim() || busy}><Icon name="send" /></button>
      </form>
    </>
  )
}

export function Devices({ room, onClose }: { room: Room; onClose: () => void }) {
  const t = useT().room
  return <Dialog title={t.devices} onClose={onClose}><Device room={room} kind="audioinput" label={t.mic} /><Device room={room} kind="videoinput" label={t.camera} /><Device room={room} kind="audiooutput" label={t.speaker} /></Dialog>
}
function Device({ room, kind, label }: { room: Room; kind: MediaDeviceKind; label: string }) {
  const t = useT().room, { devices, activeDeviceId, setActiveMediaDevice } = useMediaDeviceSelect({ kind, room }), list = devices.filter((x) => x.deviceId)
  if (!list.length) return kind === 'audiooutput' ? null : <div className="field"><span className="label">{label}</span><p className="hint">{kind === 'audioinput' ? t.noMic : t.noCam}</p></div>
  return <div className="field"><span className="label">{label}</span><Select label={label} value={list.some((x) => x.deviceId === activeDeviceId) ? activeDeviceId : list[0].deviceId} options={list.map((x, i) => ({ value: x.deviceId, label: x.label || `${label} ${i + 1}` }))} onChange={(id) => void setActiveMediaDevice(id).catch(() => toast(t.busy, true))} /></div>
}
