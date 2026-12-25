import 'server-only'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp, { type SharpOptions } from 'sharp'
import { DATA_DIR } from './env'

/** Logos, the photo, the icon and the picture for links: data/files. Every picture is drawn anew by sharp, so only its pixels are kept. */
const DIR = path.join(DATA_DIR, 'files')
export const FILE_KINDS = ['logo', 'logoDark', 'photo', 'icon', 'share'] as const
export type FileKind = (typeof FILE_KINDS)[number]
export const MAX_FILE = 6 * 1024 * 1024
const TYPES: Record<string, string> = { svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg' }

/** The name of the saved file, or null when it is not a picture. */
export async function saveFile(kind: FileKind, data: Buffer): Promise<string | null> {
  if (!data.length || data.length > MAX_FILE) return null
  const base = `${kind.toLowerCase()}-${randomBytes(6).toString('hex')}`
  const open = (o: SharpOptions = {}) => sharp(data, { limitInputPixels: 60_000_000, ...o })
  try {
    const { format, width = 0, height = 0 } = await open().metadata()
    if (!format || !['jpeg', 'png', 'webp', 'avif', 'heif', 'gif', 'svg', 'tiff'].includes(format)) return null
    await fs.mkdir(DIR, { recursive: true, mode: 0o700 })
    if (kind === 'photo') {
      await fs.writeFile(path.join(DIR, `${base}.webp`), await open().rotate().resize(320, 320, { fit: 'cover' }).webp({ quality: 84 }).toBuffer())
      return `${base}.webp`
    }
    // a drawing is made as large as it is needed, whatever size it says it has
    const sharpFor = (px: number) => open(format === 'svg' ? { density: Math.min(2400, Math.max(72, Math.ceil((72 * px) / Math.max(1, Math.min(width, height))))) } : {}).rotate()
    if (kind === 'icon') {
      await fs.writeFile(path.join(DIR, `${base}.png`), await sharpFor(192).resize(192, 192, { fit: 'contain', background: '#0000' }).png().toBuffer())
      await fs.writeFile(path.join(DIR, `${base}-touch.png`), await touchIcon(await sharpFor(180).png().toBuffer()))
      return `${base}.png`
    }
    if (kind === 'share') {
      await fs.writeFile(path.join(DIR, `${base}.jpg`), await sharpFor(1200).resize(1200, 630, { fit: 'cover' }).flatten({ background: '#ffffff' }).jpeg({ quality: 86 }).toBuffer())
      return `${base}.jpg`
    }
    // mail programs show neither svg nor webp: a png twin goes into the letters
    const mail = await open(format === 'svg' ? { density: 300 } : {}).rotate().resize({ height: 96, width: 720, fit: 'inside' }).png({ compressionLevel: 9 }).toBuffer()
    const svg = format === 'svg' && data.length <= 400_000
    const main = svg ? data : await open(format === 'svg' ? { density: 300 } : {}).rotate().resize({ height: 200, width: 1200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 92, alphaQuality: 100 }).toBuffer()
    await fs.writeFile(path.join(DIR, `${base}-mail.png`), mail)
    await fs.writeFile(path.join(DIR, `${base}.${svg ? 'svg' : 'webp'}`), main)
    return `${base}.${svg ? 'svg' : 'webp'}`
  } catch { return null }
}

/** The icon on a phone's home screen: phones show see-through parts black, so a cut-out picture gets a white ground. */
async function touchIcon(png: Buffer) {
  if ((await sharp(png).stats()).isOpaque) return sharp(png).resize(180, 180, { fit: 'cover' }).png().toBuffer()
  const background = '#ffffff'
  return sharp(png).flatten({ background }).resize(132, 132, { fit: 'contain', background }).extend({ top: 24, bottom: 24, left: 24, right: 24, background }).png().toBuffer()
}

export async function readFile(name: string): Promise<{ data: Buffer; type: string } | null> {
  const ext = /^[a-z0-9-]{1,80}\.(svg|webp|png|jpg)$/.exec(name)?.[1]
  if (!ext) return null
  try { return { data: await fs.readFile(path.join(DIR, name)), type: TYPES[ext] } } catch { return null }
}
