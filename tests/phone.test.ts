import test from 'node:test'
import assert from 'node:assert/strict'
import { homeCode, phoneSlots, showPhone, typePhone, wholePhone } from '../lib/phone'

/** a person at the keyboard: digits one by one, `<` is Backspace at the end */
function type(keys: string, home = '7', from = home ? `+${home} ` : '') {
  let text = from
  for (const k of keys) { const raw = k === '<' ? text.slice(0, -1) : text + k; text = typePhone({ raw, caret: raw.length, before: text, home }).text }
  return text
}
const paste = (raw: string, home = '7', before = '') => typePhone({ raw: before + raw, caret: (before + raw).length, before, home }).text

test('typing: groups appear, letters do not', () => {
  assert.equal(type('9991234567'), '+7 999 123 45 67'); assert.equal(type('999 где маска?'), '+7 999'); assert.equal(type('99912345678'), '+7 999 123 45 67')
  assert.equal(type('89991234567'), '+7 999 123 45 67'); assert.equal(type('8123456789'), '+7 812 345 67 89'); assert.equal(type('81234567891'), '+7 812 345 67 89')
  assert.equal(type('+442079460958'), '+44 20 7946 0958'); assert.equal(type('+4407911123456'), '+44 7911 123 456'); assert.equal(type('+380501234567'), '+380 50 123 45 67')
  assert.equal(type('2125550100', '1'), '+1 212 555 0100'); assert.equal(type('+299123456', ''), '+299 123 456')
})
test('deleting never gets stuck on a space', () => {
  assert.equal(type('9991<'), '+7 999'); assert.equal(type('9991<<'), '+7 99'); assert.equal(type('<'), '+'); assert.equal(type('<<'), ''); assert.equal(type('<373691'), '+373 69 1')
  // the cursor is right after "+7 999 ", and the space before it goes
  const r = typePhone({ raw: '+7 999123 45 67', caret: 6, before: '+7 999 123 45 67', home: '7' })
  assert.deepEqual([r.text, r.caret], ['+7 991 234 56 7', 5])
  const f = typePhone({ raw: '+7 999123 45 67', caret: 6, before: '+7 999 123 45 67', home: '7', forward: true })
  assert.deepEqual([f.text, f.caret], ['+7 999 234 56 7', 6])
  // a letter in the middle changes nothing, a digit there keeps the cursor next to it
  assert.deepEqual(typePhone({ raw: '+7 99я9 123', caret: 6, before: '+7 999 123', home: '7' }), { text: '+7 999 123', caret: 5, empty: false })
  assert.deepEqual(typePhone({ raw: '+7 9599 123', caret: 5, before: '+7 999 123', home: '7' }), { text: '+7 959 912 3', caret: 5, empty: false })
})
test('pasted and filled in by the browser', () => {
  for (const x of ['8 (900) 123-45-67', '+7 (900) 123-45-67', '79001234567', '9001234567', 'тел. +7 900 123 45 67', '007 900 123 45 67']) assert.equal(paste(x), '+7 900 123 45 67', x)
  for (const x of ['89001234567', '79001234567', '+79001234567', '9001234567']) assert.equal(paste(x, '7', '+7 '), '+7 900 123 45 67', x)
  assert.equal(paste('84951234567', '7', '+7 '), '+7 495 123 45 67'); assert.equal(paste('380501234567', '380', '+380 '), '+380 50 123 45 67')
  assert.equal(paste('07911 123456', '44'), '+44 7911 123 456'); assert.equal(paste('442079460958', '44'), '+44 20 7946 0958')
})
test('a whole number, and one with digits missing', () => {
  assert.equal(wholePhone('+7 900 123 45 67'), '+79001234567'); assert.equal(wholePhone('+7 900 123 45 6'), ''); assert.equal(wholePhone('+7 900 123 45 678'), '')
  assert.equal(wholePhone('+49 151 2345 6789'), '+4915123456789'); assert.equal(wholePhone('+299 123 456'), '+299123456'); assert.equal(wholePhone('+44 (0) 20 7946 0958'), '+442079460958'); assert.equal(wholePhone(''), '')
  assert.equal(showPhone('+37369123456'), '+373 69 123 456'); assert.equal(showPhone(''), '')
})
test('the digits still to come', () => {
  assert.deepEqual(['+7 ', '+7 9', '+7 999', '+7 999 123 45 6', '+7 999 123 45 67', '+49 151', '+', ''].map(phoneSlots), ['___ ___ __ __', '__ ___ __ __', ' ___ __ __', '_', '', '', '', ''])
})
test('the country of the browser', () => {
  assert.deepEqual([homeCode('ru', 'Asia/Makassar'), homeCode('ru-RU', 'Europe/Moscow'), homeCode('uk', ''), homeCode('en-GB', ''), homeCode('en-US', 'Europe/Berlin'), homeCode('en-US', 'America/New_York'), homeCode('xx', ''), homeCode('?', '')], ['7', '7', '380', '44', '', '1', '', ''])
})
