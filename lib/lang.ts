import { LANGS, type Lang } from '@/locales/langs'

/** The owner's pages keep a language of their own: an English admin does not turn the booking page and the calls English. */
export const OWNER_PAGE = /^\/(admin|login|setup)(\/|$)/
export const langCookie = (path: string) => (OWNER_PAGE.test(path) ? 'lang-admin' : 'lang')

const known = (v: string | null | undefined, from: Lang[]) => from.find((l) => l === v)

/**
 * Which language a page opens in. Guests: the address, their choice, their browser, the main language of the pages.
 * The owner: the address, the choice made in the admin, ADMIN_LANG, the choice made on the other pages, the main language.
 * The first setup follows the browser instead of ADMIN_LANG: its language becomes the main one for guests.
 */
export function pickLang(o: { path: string; asked: string | null; cookie: (name: string) => string | undefined; accept: string | null; langs: Lang[]; adminLang?: string }): Lang {
  const own = OWNER_PAGE.test(o.path), setup = o.path === '/setup', from = own ? LANGS : o.langs // the owner's pages come in every language
  const chosen = own ? [o.asked, o.cookie('lang-admin'), setup ? null : o.adminLang, o.cookie('lang')] : [o.asked, o.cookie('lang')]
  for (const v of chosen) { const l = known(v, from); if (l) return l }
  if (own && !setup) return o.langs[0]
  for (const part of (o.accept ?? '').split(',').slice(0, 12)) { const l = known(part.trim().slice(0, 2).toLowerCase(), from); if (l) return l }
  return o.langs[0]
}
