import type { Metadata } from 'next'
import Link from 'next/link'
import { SettingsTab } from '@/components/admin/Settings'
import { adminSettings } from '@/lib/admin'
import { requireUser } from '@/lib/auth'
import { SSO } from '@/lib/env'
import { pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { mailReady } from '@/lib/smtp'
import { adminDict } from '@/locales/admin'

const TABS = ['brand', 'texts', 'form', 'mail', 'access'] as const
export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].nav.settings } }
export default async function Page({ searchParams }: PageProps<'/admin/settings'>) {
  await requireUser('/admin/settings')
  const { tab: q } = await searchParams, tab = TABS.find((x) => x === q) ?? 'brand', { lang } = await pageContext(), a = adminDict[lang], s = getSettings()
  return (
    <>
      <header className="adm-head"><h1>{a.nav.settings}</h1></header>
      <nav className="seg tabs" aria-label={a.nav.settings}>{TABS.map((x) => <Link key={x} href={x === 'brand' ? '/admin/settings' : `/admin/settings?tab=${x}`} aria-current={x === tab ? 'page' : undefined}>{a.settings[x]}</Link>)}</nav>
      <div className="narrow"><SettingsTab key={tab} tab={tab} s={adminSettings(s)} env={!!process.env.SMTP_URL} ready={mailReady(s)} sso={SSO.name} /></div>
    </>
  )
}
