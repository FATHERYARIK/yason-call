import { LangSwitch, ThemeSwitch } from '@/components/ui'
import type { BrandView } from '@/lib/page'
import type { Lang } from '@/lib/time'
import type { ThemeChoice } from '@/lib/types'
import { publicDict } from '@/locales/public'

export function Logo({ brand, href }: { brand: BrandView; href?: string }) {
  const inner = brand.logo || brand.logoDark
    ? <>{brand.logoDark && brand.logo && <img className="on-dark" src={`/files/${brand.logoDark}`} alt={brand.name} height={36} />}<img className="on-light" src={`/files/${brand.logo || brand.logoDark}`} alt={brand.name} height={36} /></>
    : brand.name
  return href ? <a className="brand" href={href}>{inner}</a> : <span className="brand">{inner}</span>
}

/** A guest's page: the logo, the language and theme switches, the plate, a quiet footer. `mid`: one plate in the middle of the window and nothing to switch. */
export function Shell({ brand, lang, theme, mid, children }: { brand: BrandView; lang: Lang; theme: ThemeChoice; mid?: boolean; children: React.ReactNode }) {
  const t = publicDict[lang]
  return (
    <div className={`page${mid ? ' page--mid' : ''}`}>
      <header className="top">
        <Logo brand={brand} href={brand.site || '/'} />
        {!mid && <div className="top-side"><LangSwitch langs={brand.langs} /><ThemeSwitch theme={theme} /></div>}
      </header>
      <main>{children}</main>
      <footer className="bottom"><a href={brand.privacy}>{t.privacy.title}</a></footer>
    </div>
  )
}
