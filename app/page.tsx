import { Booking } from '@/components/booking/Booking'
import { Shell } from '@/components/Shell'
import { bookingProps } from '@/lib/booking-page'
import { brandView, pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'

export default async function Page({ searchParams }: PageProps<'/'>) {
  const { lang, theme } = await pageContext(), s = getSettings()
  return <Shell brand={brandView(s)} lang={lang} theme={theme}><Booking {...bookingProps(s, lang, await searchParams)} /></Shell>
}
