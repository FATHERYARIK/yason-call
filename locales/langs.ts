/** The languages of the service, two letters each. To add one, see docs/development.md: the compiler then names every place that still needs its words. */
const CODES = ['en', 'ru'] as const
export type Lang = (typeof CODES)[number]
export const LANGS: Lang[] = [...CODES]
