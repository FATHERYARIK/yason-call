import type { Lang } from './langs'
import en, { type AdminDict } from './en/admin'
import ru from './ru/admin'
export type { AdminDict }
export const adminDict: Record<Lang, AdminDict> = { en, ru }
