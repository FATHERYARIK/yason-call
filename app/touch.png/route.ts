import { drawn, touchPng } from '@/lib/art'
import { getSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'
/** The same icon for a phone's home screen. */
export const GET = async () => drawn(await touchPng(getSettings().brand), 'image/png')
