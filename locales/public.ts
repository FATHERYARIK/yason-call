import type { Lang } from '@/lib/time'
import en, { type PublicDict } from './en/public'
import ru from './ru/public'
export type { PublicDict }
export const publicDict: Record<Lang, PublicDict> = { en, ru }
