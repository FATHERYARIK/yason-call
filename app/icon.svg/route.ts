import { drawn, iconSvg } from '@/lib/art'
import { getSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'
/** The tab's icon in the accent colour, until the owner gives their own. */
export const GET = () => drawn(iconSvg(getSettings().brand), 'image/svg+xml')
