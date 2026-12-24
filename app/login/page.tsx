import '@/styles/admin.css'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/admin/Auth'
import { Shell } from '@/components/Shell'
import { currentUser, hasUser } from '@/lib/auth'
import { SSO } from '@/lib/env'
import { ownPage } from '@/lib/http'
import { brandView, pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { ssoOn } from '@/lib/sso'
import { LANGS } from '@/lib/types'
import { adminDict } from '@/locales/admin'

export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].login.title } }
export default async function Page({ searchParams }: PageProps<'/login'>) {
  const { lang, theme } = await pageContext(), { next, sso } = await searchParams, to = ownPage(next)
  if (!hasUser()) redirect('/setup')
  if (await currentUser()) redirect(to)
  return <Shell brand={{ ...brandView(getSettings()), langs: LANGS }} lang={lang} theme={theme}><AuthForm mode="login" next={to} sso={ssoOn() ? { name: SSO.name, failed: sso === 'failed' } : undefined} /></Shell>
}
