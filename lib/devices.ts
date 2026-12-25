/**
 * What browsers call microphones and speakers, turned into what people call them.
 * "Default - Headphones (High Definition Audio Device)" and its two doubles become one row: "Headphones".
 */
export type Dev = { deviceId: string; label: string }
/** An Android phone names its ways out with fixed words and lists them among the microphones: the two change together. */
export type Route = 'speaker' | 'ear' | 'wired' | 'usb' | 'bluetooth'
export type Choice = { id: string; name: string; note: string; icon: 'sound' | 'headphones' | 'mobile' | 'device'; route?: Route }

// in the order the phone itself prefers them when nothing is chosen
const ROUTES: [Route, RegExp][] = [['wired', /^wired head(set|phones?)$/i], ['usb', /^usb (audio|headset)$/i], ['bluetooth', /^bluetooth( headset| audio)?$/i], ['speaker', /^speakerphone$/i], ['ear', /^(headset )?earpiece$/i]]
const routeOf = (label: string) => ROUTES.find(([, re]) => re.test(label.trim()))?.[0]
/** the names that only repeat another device of the list */
const double = (d: Dev) => d.deviceId === 'default' || d.deviceId === 'communications'
const real = (list: Dev[]) => { const all = list.filter((d) => d.deviceId), own = all.filter((d) => !double(d)); return own.length ? own : all.slice(0, 1) }
/** the microphones of this list are the ways the sound goes, too */
export const routed = (inputs: Dev[]) => real(inputs).some((d) => routeOf(d.label) === 'speaker')

function split(label: string) {
  const s = label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '').trim(), m = /^(.+?)\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)$/.exec(s)
  // "Digital Audio (S/PDIF) (High Definition Audio Device)": only the last pair of brackets is the maker's part
  if (!m) return [s, '']
  const at = s.lastIndexOf(' ('), last = s.slice(at + 2, -1)
  return at > 0 && !/[()]/.test(last) ? [s.slice(0, at).trim(), last.replace(/^\d+- /, '')] : [m[1], m[2].replace(/^\d+- /, '')]
}
const icon = (label: string, route?: Route): Choice['icon'] =>
  route === 'ear' ? 'mobile' : route && route !== 'speaker' ? 'headphones'
    : /head(phone|set)|airpods|buds|earphone|науш|гарнитур|bluetooth/i.test(label) ? 'headphones' : /monitor|display|hdmi|nvidia high definition|\btv\b|монитор|телевизор/i.test(label) ? 'device' : 'sound'

export function choices(list: Dev[]): Choice[] {
  const out = real(list).map((d) => { const [name, note] = split(d.label), route = routeOf(d.label); return { id: d.deviceId, name, note, icon: icon(d.label, route), route } })
  // two of the same make: told apart by a number
  return out.map((c, i) => { const same = out.filter((x) => x.name === c.name && x.note === c.note); return same.length > 1 && c.name ? { ...c, name: `${c.name} ${same.indexOf(c) + 1 || i + 1}` } : c })
}

/** The device behind "default": the browser writes its name into the label. */
export function behindDefault(list: Dev[]) {
  const d = list.find((x) => x.deviceId === 'default')
  return d && real(list).filter((r) => r.deviceId !== 'default' && r.label && d.label.endsWith(r.label)).sort((a, b) => b.label.length - a.label.length)[0]?.deviceId
}
/** Which row is in use. `sure` is false when the phone has chosen by itself and this is only the likely one. */
export function inUse(list: Dev[], active: string | undefined): { id: string; sure: boolean } {
  const own = real(list)
  if (own.some((d) => d.deviceId === active)) return { id: active!, sure: true }
  const named = behindDefault(list)
  if (named) return { id: named, sure: true }
  for (const [r] of ROUTES) { const d = own.find((x) => routeOf(x.label) === r); if (d) return { id: d.deviceId, sure: false } }
  return { id: own.length === 1 ? own[0].deviceId : '', sure: own.length === 1 }
}

/** Browsers that come with a phone or live inside another app: they are the ones that lose the sound of a call. */
export const oddBrowser = (ua: string) => /Android/.test(ua) && /MiuiBrowser|HuaweiBrowser|VivoBrowser|HeyTapBrowser|OppoBrowser|UCBrowser|; wv\)/.test(ua)
/** a link that opens this page in Chrome on Android */
export const chromeLink = (url: string) => { const u = new URL(url); return `intent://${u.host}${u.pathname}#Intent;scheme=${u.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end` }
