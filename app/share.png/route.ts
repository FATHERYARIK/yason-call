import { drawn, sharePng } from '@/lib/art'
import { getSettings } from '@/lib/settings'

export const dynamic = 'force-dynamic'
/** What a messenger shows with a link to this service, until the owner gives their own picture. */
export const GET = async () => drawn(await sharePng(getSettings().brand), 'image/png')
