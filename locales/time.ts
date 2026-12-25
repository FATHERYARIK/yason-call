import type { Lang } from './langs'
import en, { type TimeWords } from './en/time'
import ru from './ru/time'
export const timeDict: Record<Lang, TimeWords> = { en, ru }
