import test from 'node:test'
import assert from 'node:assert/strict'
import { behindDefault, choices, chromeLink, inUse, oddBrowser, routed } from '../lib/devices'

const d = (deviceId: string, label: string) => ({ deviceId, label })
const WINDOWS = [d('default', 'Default - Headphones (High Definition Audio Device)'), d('communications', 'Communications - Headphones (High Definition Audio Device)'), d('a', 'Desk Monitor (NVIDIA High Definition Audio)'), d('b', 'Digital Audio (S/PDIF) (High Definition Audio Device)'), d('c', 'Headphones (High Definition Audio Device)'), d('e', 'Speakers (USB Audio)')]
const ANDROID = [d('default', 'Default'), d('1', 'Speakerphone'), d('2', 'Headset earpiece')]

test('the doubles of Windows go, the names are short', () => {
  const c = choices(WINDOWS)
  assert.deepEqual(c.map((x) => [x.id, x.name, x.note, x.icon]), [['a', 'Desk Monitor', 'NVIDIA High Definition Audio', 'device'], ['b', 'Digital Audio (S/PDIF)', 'High Definition Audio Device', 'sound'], ['c', 'Headphones', 'High Definition Audio Device', 'headphones'], ['e', 'Speakers', 'USB Audio', 'sound']])
})
test('the row in use: behind "default", chosen, gone', () => {
  assert.equal(behindDefault(WINDOWS), 'c')
  assert.deepEqual(inUse(WINDOWS, 'default'), { id: 'c', sure: true })
  assert.deepEqual(inUse(WINDOWS, 'communications'), { id: 'c', sure: true })
  assert.deepEqual(inUse(WINDOWS, 'e'), { id: 'e', sure: true })
  assert.deepEqual(inUse(WINDOWS, 'unplugged'), { id: 'c', sure: true })
})
test('a browser in Russian names the default in its own words', () => {
  const list = [d('default', 'По умолчанию - Микрофон (2- USB Audio)'), d('m', 'Микрофон (2- USB Audio)'), d('n', 'Микрофон (Realtek(R) Audio)')]
  assert.equal(behindDefault(list), 'm')
  assert.deepEqual(choices(list).map((x) => [x.name, x.note]), [['Микрофон', 'USB Audio'], ['Микрофон', 'Realtek(R) Audio']])
})
test('an Android phone: the ways out are among the microphones', () => {
  assert.equal(routed(ANDROID), true); assert.equal(routed(WINDOWS), false)
  assert.deepEqual(choices(ANDROID).map((x) => [x.id, x.route, x.icon]), [['1', 'speaker', 'sound'], ['2', 'ear', 'mobile']])
  assert.deepEqual(inUse(ANDROID, 'default'), { id: '1', sure: false })
  assert.deepEqual(inUse([...ANDROID, d('3', 'Bluetooth headset')], 'default'), { id: '3', sure: false })
  assert.deepEqual(inUse(ANDROID, '2'), { id: '2', sure: true })
})
test('one device, no names, nothing at all', () => {
  assert.deepEqual(choices([d('default', '')]).map((x) => [x.id, x.name]), [['default', '']])
  assert.deepEqual(choices([]), []); assert.deepEqual(choices([d('', '')]), [])
  assert.deepEqual(inUse([d('default', 'Default')], 'default'), { id: 'default', sure: true })
  assert.deepEqual(inUse([], undefined), { id: '', sure: false })
})
test('numbers of the maker go, two of a kind are told apart', () => {
  assert.deepEqual(choices([d('x', 'HD Pro Webcam C920 (046d:082d)')]).map((x) => [x.name, x.note]), [['HD Pro Webcam C920', '']])
  assert.deepEqual(choices([d('x', 'USB Mic'), d('y', 'USB Mic')]).map((x) => x.name), ['USB Mic 1', 'USB Mic 2'])
})
test('the browser of a Xiaomi phone is sent to Chrome, Chrome is not', () => {
  assert.equal(oddBrowser('Mozilla/5.0 (Linux; U; Android 13; ru-ru; 22101316G) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/112.0.5615.136 Mobile Safari/537.36 XiaoMi/MiuiBrowser/14.69.0-gn'), true)
  assert.equal(oddBrowser('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36'), false)
  assert.equal(oddBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X) AppleWebKit/605.1.15'), false)
  assert.equal(chromeLink('https://call.example.com/r/abc'), 'intent://call.example.com/r/abc#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=https%3A%2F%2Fcall.example.com%2Fr%2Fabc;end')
})
