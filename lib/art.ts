import 'server-only'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { onAccent } from './color'
import { readFile } from './files'
import type { Settings } from './types'

/** Pictures the service draws itself while the owner has not given their own: the icon, and the one messengers show with a link. */
type Brand = Settings['brand']
const camera = (a: string, corner: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${corner}" fill="${a}"/><g fill="${onAccent(a)}"><rect x="6" y="10" width="13" height="12" rx="3"/><path d="M21 14.200 25.200 11.600a.5.5 0 0 1 .8.400v8a.5.5 0 0 1-.8.400L21 17.800z"/></g></svg>`
export const iconSvg = (b: Brand) => camera(b.accent, 9)

// drawn once for each look: strangers ask for these, and drawing takes the processor
const kept = new Map<string, Promise<Buffer>>()
function once(key: string, draw: () => Promise<Buffer>) {
  if (!kept.has(key)) { if (kept.size > 7) kept.clear(); kept.set(key, draw().catch((e) => { kept.delete(key); throw e })) }
  return kept.get(key)!
}
/** the phone rounds the corners itself */
export const touchPng = (b: Brand) => once(`touch ${b.accent}`, () => sharp(Buffer.from(camera(b.accent, 0)), { density: 405 }).resize(180, 180).png().toBuffer())

const look = (b: Brand) => [b.accent, b.logo, b.icon].join(' ')
/** 1200 x 630: the logo, or the icon, in the middle of a quiet plate. No words: the title is written under it anyway, and a server has no fonts to count on. */
export const sharePng = (b: Brand) => once(`share ${look(b)}`, async () => {
  const own = (b.logo && (await readFile(b.logo))) || (b.icon && (await readFile(b.icon))) || null, logo = !!b.logo && !!own
  const src = own?.data ?? Buffer.from(iconSvg(b)), { width = 32, height = 32, format } = await sharp(src).metadata(), box = logo ? { width: 640, height: 220 } : { width: 240, height: 240 }
  const scale = Math.min(box.width / width, box.height / height)
  const mark = await sharp(src, format === 'svg' ? { density: Math.min(2400, Math.max(72, Math.ceil(72 * scale))) } : {}).resize({ ...box, fit: 'inside' }).png().toBuffer()
  return sharp({ create: { width: 1200, height: 630, channels: 3, background: '#f4f5f8' } }).composite([{ input: mark }, { input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="12"><rect width="1200" height="12" fill="${b.accent}"/></svg>`), gravity: 'south' }]).png().toBuffer()
})

/** Addresses for the page's head. The drawn ones change with the look, so nobody keeps an old copy. */
export function artLinks(b: Brand) {
  const v = createHash('sha256').update(look(b)).digest('hex').slice(0, 8)
  return {
    icon: b.icon ? `/files/${b.icon}` : `/icon.svg?v=${v}`, touch: b.icon ? `/files/${b.icon.replace(/\.png$/, '-touch.png')}` : `/touch.png?v=${v}`,
    share: b.share ? `/files/${b.share}` : `/share.png?v=${v}`,
  }
}
export const drawn = (data: string | Buffer, type: string) => new Response(typeof data === 'string' ? data : new Uint8Array(data), { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'cross-origin' } })
