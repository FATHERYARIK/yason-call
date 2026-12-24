import '@/styles/admin.css'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/admin/Auth'
import { Shell } from '@/components/Shell'
import { hasUser, setupCode } from '@/lib/auth'
import { brandView, pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { LANGS } from '@/lib/types'
import { adminDict } from '@/locales/admin'

export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].setup.title } }
export default async function Page() {
  if (hasUser()) redirect('/admin')
  setupCode() // prints it to the log when it is not given
  const { lang, theme } = await pageContext()
  return <Shell brand={{ ...brandView(getSettings()), langs: LANGS }} lang={lang} theme={theme}><AuthForm mode="setup" next="/admin/settings" needCode /></Shell>
}
