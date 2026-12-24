'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon, LangSwitch, post, ThemeSwitch, type IconName } from '@/components/ui'
import { LANGS, type ThemeChoice } from '@/lib/types'
import { useA } from './kit'

export function Nav({ logo, count, theme }: { logo: React.ReactNode; count: number; theme: ThemeChoice }) {
  const t = useA().nav, path = usePathname()
  const all: [string, string, IconName][] = [['/admin', t.calls, 'video'], ['/admin/schedule', t.schedule, 'calendar'], ['/admin/history', t.history, 'history'], ['/admin/widget', t.widget, 'code'], ['/admin/settings', t.settings, 'gear']]
  const here = (href: string) => (href === '/admin' ? path === '/admin' || path.startsWith('/admin/calls') : path.startsWith(href))
  return (
    <aside className="side">
      <div className="side-logo">{logo}</div>
      <nav className="side-nav" aria-label={t.menu}>{all.map(([href, label, icon]) => <Link key={href} href={href} aria-current={here(href) ? 'page' : undefined}><Icon name={icon} /><span>{label}</span>{href === '/admin' && count > 0 && <b className="side-count">{count}</b>}</Link>)}</nav>
      <div className="side-foot">
        <a href="/" target="_blank" rel="noopener"><Icon name="out" /><span>{t.page}</span></a>
        <button type="button" onClick={async () => { await post('/api/auth', { action: 'logout' }); location.href = '/login' }}><Icon name="exit" /><span>{t.out}</span></button>
        <div className="side-look"><ThemeSwitch theme={theme} /><LangSwitch langs={LANGS} /></div>
      </div>
    </aside>
  )
}
