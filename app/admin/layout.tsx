import '@/styles/admin.css'
import { Nav } from '@/components/admin/Nav'
import { Logo } from '@/components/Shell'
import { attention } from '@/lib/admin'
import { requireUser } from '@/lib/auth'
import { brandView, pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { theme, path } = await pageContext()
  await requireUser(path)
  return <div className="adm"><Nav logo={<Logo brand={brandView(getSettings())} href="/admin" />} count={attention()} theme={theme} /><main className="adm-main">{children}</main></div>
}
