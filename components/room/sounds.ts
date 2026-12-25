'use client'

/** Everything the room plays by itself, and the ear it has for its own microphone. */
import { TrackEvent, type LocalAudioTrack } from 'livekit-client'
import { useEffect, useRef, useState } from 'react'

let audio: AudioContext | null = null, rang = 0
/** Called inside a click: a sound that starts later by itself would be kept silent, above all in Safari. */
export function wakeSound() {
  try { if (!audio || audio.state === 'closed') audio = new AudioContext(); if (audio.state !== 'running') void audio.resume().catch(() => null) } catch { /* no sound then */ }
}
export function endSound() { void audio?.close().catch(() => null); audio = null }
/** Two bell notes when somebody comes in: heard over a talk and from another tab, played where the call is played. Several people at once ring once. */
export async function chime(sink = '') {
  if (Date.now() - rang < 1200) return
  rang = Date.now()
  wakeSound()
  const a = audio as (AudioContext & { sinkId?: unknown; setSinkId?: (id: string) => Promise<void> }) | null, to = sink === 'default' ? '' : sink
  if (!a) return
  try {
    if (a.setSinkId && a.sinkId !== to) await a.setSinkId(to).catch(() => null)
    if (a.state !== 'running') await Promise.race([a.resume(), new Promise((r) => setTimeout(r, 400))])
    if (a.state !== 'running') return // a late ring would only puzzle
    bell(a, a.destination, a.currentTime + 0.02)
  } catch { /* no sound then */ }
}
function bell(a: AudioContext, to: AudioNode, at: number) {
  for (const [f, late] of [[659.3, 0], [987.8, 0.16]]) for (const [n, loud] of [[1, 0.26], [2, 0.05]]) { // the second tone is what makes it a bell and not a beep
    const o = a.createOscillator(), g = a.createGain(), t = at + late
    o.frequency.value = f * n
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8)
    o.connect(g).connect(to); o.start(t); o.stop(t + 0.85)
  }
}

let quiet: (() => void) | null = null
export function hushRing() { quiet?.(); quiet = null }
/**
 * The bell as a test of the sound: three times, on the device asked for. It goes the very way the voices go, through an
 * element opened at this moment: a phone decides where a sound is heard when it starts, and the test has to be true.
 */
export async function ring(sink = '') {
  hushRing(); wakeSound()
  const a = audio
  if (!a) return
  const out = a.createMediaStreamDestination(), el = new Audio() as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }
  let on = true
  const end = setTimeout(() => stop(), 4200), stop = () => { on = false; clearTimeout(end); el.pause(); el.srcObject = null; out.disconnect() }
  quiet = stop
  try {
    el.srcObject = out.stream
    if (sink && el.setSinkId) await el.setSinkId(sink).catch(() => null)
    await el.play()
    if (on) for (const n of [0, 1.2, 2.4]) bell(a, out, a.currentTime + 0.12 + n)
  } catch { /* no sound then: the person says so and goes on to the next device */ }
}

/** How loud a microphone is, ten times a second: `see` gets the peak, 0 to 1. Works on the track that is in the call, so what is seen here is what the others get. */
export function useLevel(track: LocalAudioTrack | undefined, on: boolean, see: (peak: number) => void) {
  const now = useRef(see), [turn, setTurn] = useState(0)
  useEffect(() => { now.current = see })
  // another microphone in the same track
  useEffect(() => { const again = () => setTurn((n) => n + 1); track?.on(TrackEvent.Restarted, again); return () => { track?.off(TrackEvent.Restarted, again) } }, [track])
  useEffect(() => {
    if (!track || !on) return
    wakeSound()
    if (!audio) return
    try {
      const from = audio.createMediaStreamSource(new MediaStream([track.mediaStreamTrack])), a = audio.createAnalyser(), wave = new Float32Array(a.fftSize = 4096)
      from.connect(a)
      const t = setInterval(() => { if (audio?.state !== 'running') return; a.getFloatTimeDomainData(wave); let top = 0; for (const v of wave) if (Math.abs(v) > top) top = Math.abs(v); now.current(top) }, 100)
      return () => { clearInterval(t); from.disconnect() }
    } catch { /* nothing to measure with */ }
  }, [track, on, turn])
}
