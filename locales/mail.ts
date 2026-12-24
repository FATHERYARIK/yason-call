import type { Lang } from '@/lib/time'
import en, { type MailDict } from './en/mail'
import ru from './ru/mail'
export type { MailDict }
export const mailDict: Record<Lang, MailDict> = { en, ru }
