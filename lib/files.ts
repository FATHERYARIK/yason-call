import 'server-only'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp, { type SharpOptions } from 'sharp'
import { DATA_DIR } from './env'

/** Logos and the photo: data/files. Every picture is drawn anew by sharp, so only its pixels are kept. */
const DIR = path.join(DATA_DIR, 'files')
export const FILE_KINDS = ['logo', 'logoDark', 'photo'] as const
export type FileKind = (typeof FILE_KINDS)[number]
export const MAX_FILE = 6 * 1024 * 1024
const TYPES: Record<string, string> = { svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png' }

/** The name of the saved file, or null when it is not a picture. */
export async function saveFile(kind: FileKind, data: Buffer): Promise<string | null> {
  if (!data.length || data.length > MAX_FILE) return null
  const base = `${kind.toLowerCase()}-${randomBytes(6).toString('hex')}`
  const open = (o: SharpOptions = {}) => sharp(data, { limitInputPixels: 60_000_000, ...o })
  try {
    const { format } = await open().metadata()
    if (!format || !['jpeg', 'png', 'webp', 'avif', 'heif', 'gif', 'svg', 'tiff'].includes(format)) return null
    await fs.mkdir(DIR, { recursive: true, mode: 0o700 })
    if (kind === 'photo') {
      await fs.writeFile(path.join(DIR, `${base}.webp`), await open().rotate().resize(320, 320, { fit: 'cover' }).webp({ quality: 84 }).toBuffer())
      return `${base}.webp`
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

export async function readFile(name: string): Promise<{ data: Buffer; type: string } | null> {
  const ext = /^[a-z0-9-]{1,80}\.(svg|webp|png)$/.exec(name)?.[1]
  if (!ext) return null
  try { return { data: await fs.readFile(path.join(DIR, name)), type: TYPES[ext] } } catch { return null }
}
