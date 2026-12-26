import test from 'node:test'
import assert from 'node:assert/strict'
import { langCookie, pickLang } from '../lib/lang'

const ask = (path: string, o: { asked?: string; cookies?: Record<string, string>; accept?: string; langs?: ('en' | 'ru')[]; adminLang?: string } = {}) =>
  pickLang({ path, asked: o.asked ?? null, cookie: (n) => o.cookies?.[n], accept: o.accept ?? null, langs: o.langs ?? ['ru', 'en'], adminLang: o.adminLang })

test('guests: the address, their choice, their browser, the main language', () => {
  assert.equal(ask('/', { asked: 'en', cookies: { lang: 'ru' } }), 'en')
  assert.equal(ask('/', { cookies: { lang: 'en' }, accept: 'ru' }), 'en')
  assert.equal(ask('/r/abc', { accept: 'de-DE,en;q=0.8,ru;q=0.5' }), 'en')
  assert.equal(ask('/', { accept: 'de' }), 'ru')
  assert.equal(ask('/', { asked: 'en', cookies: { lang: 'en' }, accept: 'en', langs: ['ru'] }), 'ru', 'a language that is turned off')
})

test('the admin has a language of its own', () => {
  for (const p of ['/admin', '/admin/settings', '/login']) {
    assert.equal(ask(p, { adminLang: 'en', cookies: { lang: 'ru' }, accept: 'ru' }), 'en', p)
    assert.equal(ask(p, { adminLang: 'en', cookies: { 'lang-admin': 'ru' } }), 'ru', 'the switch in the admin wins')
  }
  assert.equal(ask('/', { adminLang: 'en', cookies: { 'lang-admin': 'en' } }), 'ru', 'guests do not notice')
  assert.equal(ask('/setup', { adminLang: 'en', accept: 'ru' }), 'ru', 'the first setup follows the browser')
  assert.equal(ask('/administrator', { adminLang: 'en' }), 'ru', 'not a page of the owner')
  assert.equal(ask('/admin', { langs: ['ru'], adminLang: 'en' }), 'en', 'a language guests do not have')
  assert.equal(langCookie('/admin/schedule'), 'lang-admin'); assert.equal(langCookie('/b/1'), 'lang')
})

test('without ADMIN_LANG everything is as before', () => {
  assert.equal(ask('/admin', { accept: 'en' }), 'ru')
  assert.equal(ask('/admin', { cookies: { lang: 'en' } }), 'en')
  assert.equal(ask('/setup', { accept: 'en-GB' }), 'en')
  assert.equal(ask('/admin', { asked: 'xx', cookies: { lang: '<script>' } }), 'ru')
})
