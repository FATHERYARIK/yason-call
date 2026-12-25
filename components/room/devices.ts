'use client'

/** The microphone, the speaker and the camera in use: one row per device, the choice kept for the next call. */
import { createLocalAudioTrack, MediaDeviceFailure, RoomEvent, type LocalAudioTrack, type Room } from 'livekit-client'
import { useEffect, useState } from 'react'
import { behindDefault, choices, inUse, routed } from '@/lib/devices'

const KEY = { audioinput: 'call-mic', audiooutput: 'call-out', videoinput: 'call-camera' }
export const kept = (key: string) => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }
export const keep = (key: string, value: string) => { try { if (value) localStorage.setItem(key, value); else localStorage.removeItem(key) } catch { /* blocked storage */ } }
/** What was chosen the last time. A wish, not an order: with the device unplugged the browser takes its own. */
export const wished = (kind: MediaDeviceKind) => { const id = kept(KEY[kind]); return id ? { deviceId: id } : {} }

export const android = () => /Android/.test(navigator.userAgent)
// Safari has the function, but the voices of a call do not follow it
const sinks = () => 'setSinkId' in HTMLMediaElement.prototype && !navigator.vendor.startsWith('Apple')

/** The list as it is now. Only looked at: the hook of the library would ask for the microphone once more by itself. The names come with the permission. */
function useList(room: Room, kind: MediaDeviceKind) {
  const [list, set] = useState<MediaDeviceInfo[]>([]), [active, setActive] = useState(room.getActiveDevice(kind))
  useEffect(() => {
    let on = true
    const see = () => { setActive(room.getActiveDevice(kind)); void navigator.mediaDevices?.enumerateDevices().then((all) => { if (on) set(all.filter((d) => d.kind === kind)) }).catch(() => null) }
    const EVENTS = [RoomEvent.LocalTrackPublished, RoomEvent.ActiveDeviceChanged, RoomEvent.MediaDevicesChanged] as const
    see(); for (const e of EVENTS) room.on(e, see)
    return () => { on = false; for (const e of EVENTS) room.off(e, see) }
  }, [room, kind])
  return [list, active] as const
}

export function useDevice(room: Room, kind: MediaDeviceKind) {
  const [devices, active] = useList(room, kind), used = inUse(devices, active)
  /** resolves to false when the device did not start; the one before it is taken back, or there would be no microphone at all */
  const pick = async (id: string) => {
    const row = choices(devices).find((c) => c.id === id), whole = behindDefault(devices) === id ? 'default' : id
    try { await room.switchActiveDevice(kind, whole) } catch { if (used.id && used.id !== id) await room.switchActiveDevice(kind, used.sure ? used.id : 'default').catch(() => null); return false }
    // a phone starts every call loud; the camera of a phone is turned with a button of its own
    if (!row?.route && !(kind === 'videoinput' && android())) keep(KEY[kind], whole === 'default' ? '' : id)
    return true
  }
  return { list: choices(devices), used, pick, routes: kind === 'audioinput' && routed(devices) }
}
export type Device = ReturnType<typeof useDevice>

/** Where the sound goes. A computer has a list of its own for it; on Android it goes along with the microphone; an iPhone lets nobody choose. */
export function useWays(room: Room) {
  const mics = useDevice(room, 'audioinput'), outs = useDevice(room, 'audiooutput'), own = mics.routes ? mics : outs
  const free = mics.routes || (sinks() && outs.list.length > 0), list = free ? own.list : []
  const loud = mics.routes ? list.find((c) => c.route === 'speaker') : undefined, ear = mics.routes ? list.find((c) => c.route === 'ear') : undefined
  return { mics, list, used: free ? own.used : { id: '', sure: false }, pick: own.pick, byMic: mics.routes, /** a phone with nothing plugged in: loud or at the ear */ pair: loud && ear && list.length === 2 ? { loud: loud.id, ear: ear.id } : null }
}
export type Ways = ReturnType<typeof useWays>

/** The microphone chosen the last time; when it does not start, any other. Without a permission there is none. */
export const takeMic = (room: Room) => createLocalAudioTrack({ ...room.options.audioCaptureDefaults }).catch((e) => {
  if (MediaDeviceFailure.getFailure(e) === MediaDeviceFailure.PermissionDenied || !kept(KEY.audioinput)) return null
  forget('audioinput'); room.options.audioCaptureDefaults = { ...room.options.audioCaptureDefaults, deviceId: undefined }
  return createLocalAudioTrack({ ...room.options.audioCaptureDefaults }).catch(() => null)
})
/** a device that would not start is not tried again in the next call */
export const forget = (kind: MediaDeviceKind) => keep(KEY[kind], '')

/**
 * A phone goes over to its quiet speaker, the one for the ear, as soon as a page takes the microphone; some browsers leave
 * it there. With nothing plugged in the loud one is asked for by name, before the track is in the call.
 */
export async function loudly(track: LocalAudioTrack, room: Room) {
  if (!android()) return track
  try {
    const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'), all = choices(list), loud = all.find((c) => c.route === 'speaker')
    if (!loud || all.some((c) => c.route && c.route !== 'speaker' && c.route !== 'ear') || track.mediaStreamTrack.getSettings().deviceId === loud.id) return track
    await track.setDeviceId({ exact: loud.id })
    return track
  } catch { track.stop(); return takeMic(room) }
}
