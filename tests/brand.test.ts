import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yason-call-'))
process.env.DATA_DIR = dir
process.env.APP_SECRET = 'x'.repeat(40)
process.env.APP_URL = 'https://call.example.com'

const { useMemoryDb } = await import('../lib/db')
const { saveFile, readFile } = await import('../lib/files')
const { sharePng, touchPng, artLinks } = await import('../lib/art')
const { DEFAULTS, putSection, getSettings } = await import('../lib/settings')
const { clock, timeIn, dateWords, weekStart, weekOrder, inWeek, setFormats, allZones, city } = await import('../lib/time')
const { LANGS } = await import('../locales/langs')
const { linkOnWhite, contrast } = await import('../lib/color')
test.after(() => fs.rmSync(dir, { recursive: true, force: true }))

const size = async (name: string) => { const m = await sharp((await readFile(name))!.data).metadata(); return [m.width, m.height, m.format, m.hasAlpha] }
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#c00"/></svg>')

test('the owner\'s icon and picture for links', async () => {
  const icon = (await saveFile('icon', svg))!, solid = (await saveFile('icon', await sharp({ create: { width: 64, height: 64, channels: 3, background: '#0a0' } }).png().toBuffer()))!
  assert.deepEqual(await size(icon), [192, 192, 'png', true]); assert.deepEqual(await size(icon.replace('.png', '-touch.png')), [180, 180, 'png', false])
  const corner = async (n: string) => [...(await sharp((await readFile(n))!.data).removeAlpha().extract({ left: 1, top: 1, width: 1, height: 1 }).raw().toBuffer())]
  assert.deepEqual(await corner(icon.replace('.png', '-touch.png')), [255, 255, 255]); assert.deepEqual(await corner(solid.replace('.png', '-touch.png')), [0, 170, 0], 'a full square has no white frame')
  const share = (await saveFile('share', await sharp({ create: { width: 900, height: 900, channels: 4, background: '#00f8' } }).png().toBuffer()))!
  assert.match(share, /\.jpg$/); assert.deepEqual(await size(share), [1200, 630, 'jpeg', false]); assert.equal((await readFile(share))!.type, 'image/jpeg')
  assert.equal(await saveFile('icon', Buffer.from('not a picture')), null); assert.equal(await readFile('../secret.key'), null)

  useMemoryDb()
  const b = putSection('brand', { icon, share })
  assert.deepEqual(artLinks(b), { icon: `/files/${icon}`, touch: `/files/${icon.replace('.png', '-touch.png')}`, share: `/files/${share}` })
})

test('without them the service draws its own, with a logo or without', async () => {
  const plain = DEFAULTS.brand, logo = (await saveFile('logo', svg))!
  for (const b of [plain, { ...plain, logo }, { ...plain, accent: '#ffcc00' }]) {
    const m = await sharp(await sharePng(b)).metadata(); assert.deepEqual([m.width, m.height, m.format], [1200, 630, 'png'])
  }
  assert.equal(await sharePng(plain), await sharePng(plain), 'drawn once')
  assert.deepEqual((await sharp(await touchPng(plain)).metadata()).width, 180)
  assert.notEqual(artLinks(plain).share, artLinks({ ...plain, logo }).share, 'a new look has a new address')
})

test('times and weeks the way the owner writes them', () => {
  useMemoryDb()
  const at = new Date('2026-12-26T15:05:00Z')
  getSettings(); assert.deepEqual([timeIn(at, 'UTC'), weekStart('2026-12-27'), weekOrder()[0], dateWords('2026-12-26', 'en')], ['15:05', '2026-12-21', 1, 'Saturday 26 December'.replace('Saturday ', dateWords('2026-12-26', 'en').includes(',') ? 'Saturday, ' : 'Saturday ')])
  putSection('brand', { clock: '12', week: 7 }); getSettings()
  assert.deepEqual([timeIn(at, 'UTC'), clock('00:00'), clock('12:30'), clock('24:00'), clock('09:15')], ['3:05 pm', '12:00 am', '12:30 pm', '12:00 am', '9:15 am'])
  assert.deepEqual([weekStart('2026-12-27'), weekStart('2026-12-26'), inWeek('2026-12-26'), weekOrder()[0], dateWords('2026-12-26', 'en')], ['2026-12-27', '2026-12-20', 6, 7, 'Saturday, December 26'])
  assert.equal(putSection('brand', { clock: '13', week: 3 }).clock, '12')
  setFormats({ clock: '24', week: 1 })
})

test('every language is complete', async () => {
  const widget = fs.readFileSync(new URL('../public/embed.js', import.meta.url), 'utf8')
  for (const l of LANGS) {
    assert.match(widget, new RegExp(`^ {4}${l}: \\{ close: '`, 'm'), `public/embed.js has no words for ${l}`)
    assert.ok(DEFAULTS.texts[l].title && DEFAULTS.texts[l].intro)
    const names = allZones(l).map((z) => city(z, l)); assert.equal(new Set(names).size, names.length); assert.ok(names.length > 300)
  }
})

test('a link in a letter can be read whatever the accent', () => {
  for (const a of ['#ffcc00', '#4268ba', '#ffffff', '#000000', '#7dd3fc']) assert.ok(contrast(linkOnWhite(a), '#ffffff') >= 4.5, a)
})
