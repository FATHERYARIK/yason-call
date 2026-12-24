import { Booking } from '@/components/booking/Booking'
import { EmbedSize } from '@/components/booking/EmbedSize'
import { bookingProps } from '@/lib/booking-page'
import { pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'

/** The booking without a page around it: this is what other sites show in a frame (public/embed.js). */
export default async function Page({ searchParams }: PageProps<'/embed'>) {
  const { lang } = await pageContext(), q = await searchParams
  return <main className={`embed${q.fit ? ' embed--fit' : ''}`}><Booking embed {...bookingProps(getSettings(), lang, q)} /><EmbedSize /></main>
}
