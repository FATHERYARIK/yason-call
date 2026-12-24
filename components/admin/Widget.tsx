'use client'

import { useState } from 'react'
import { CopyButton, useLang, useT } from '@/components/ui'
import type { Lang } from '@/lib/time'
import type { ThemeChoice } from '@/lib/types'
import { publicDict } from '@/locales/public'
import { SaveBar, useA, useSection } from './kit'

type Kind = 'inline' | 'popup' | 'frame'
export function Widget({ origin, langs, sites, open }: { origin: string; langs: Lang[]; sites: string[]; open: boolean }) {
  const t = useA().widget, d = useT(), lang = useLang(), [kind, setKind] = useState<Kind>('inline'), [theme, setTheme] = useState<ThemeChoice>('auto'), [l, setL] = useState<Lang | ''>('')
  const s = useSection('widget', { text: sites.join('\n') }, (v) => ({ sites: v.text.split(/[\s,]+/).filter(Boolean) }), (v) => ({ text: (v as unknown as { sites: string[] }).sites.join('\n') }))
  const attrs = `${theme !== 'auto' ? ` data-theme="${theme}"` : ''}${l ? ` data-lang="${l}"` : ''}`, query = new URLSearchParams({ ...(theme !== 'auto' ? { theme } : {}), ...(l ? { lang: l } : {}) }), src = `${origin}/embed${query.size ? `?${query}` : ''}`
  const label = publicDict[l || langs[0]].book.submit
  const code = kind === 'inline' ? `<div data-yason-call="inline"${attrs}></div>\n<script src="${origin}/embed.js" async></script>`
    : kind === 'popup' ? `<a href="${origin}/" data-yason-call="popup"${attrs}>${label}</a>\n<script src="${origin}/embed.js" async></script>`
      : `<iframe src="${src.replace(/&/g, '&amp;')}" title="${label}" allow="clipboard-write; web-share" style="width:100%;height:820px;border:0;color-scheme:light"></iframe>`
  return (
    <>
      <section className="card pad">
        <div className="seg tabs" role="group" style={{ alignSelf: 'start' }}>{(['inline', 'popup', 'frame'] as Kind[]).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{t[k]}</button>)}</div>
        <div className="two">
          <div className="field"><span className="label">{t.theme}</span><div className="chips">{(['auto', 'light', 'dark'] as ThemeChoice[]).map((x) => <button key={x} type="button" className="chip" aria-pressed={theme === x} onClick={() => setTheme(x)}>{x === 'auto' ? t.auto : d.theme[x]}</button>)}</div></div>
          {langs.length > 1 && <div className="field"><span className="label">{t.lang}</span><div className="chips">{(['', ...langs] as (Lang | '')[]).map((x) => <button key={x} type="button" className="chip" aria-pressed={l === x} onClick={() => setL(x)}>{x ? publicDict[x].langName : t.auto}</button>)}</div></div>}
        </div>
        <div className="field"><div className="label"><span>{t.code}</span><small>{kind === 'frame' ? t.frameHint : t.codeHint}</small></div><pre className="code" tabIndex={0}><code>{code}</code></pre></div>
        <div className="acts"><CopyButton text={code} className="btn btn--main" /></div>
      </section>
      <section className="card pad"><h2>{t.preview}</h2>{!open && <p className="note note--amber">{t.previewClosed}</p>}
        <iframe key={src + lang} className="preview" src={src} title={t.preview} allow="clipboard-write" ref={(el) => { if (!el) return; const on = (e: MessageEvent) => { if (e.source === el.contentWindow && e.data?.type === 'yason-call:height') el.style.height = `${Math.min(4000, Number(e.data.height) || 0)}px` }; window.addEventListener('message', on); return () => window.removeEventListener('message', on) }} /></section>
      <section className="card pad"><h2>{t.link}</h2><p className="hint">{t.linkHint}</p><div className="linkbox"><code>{origin}</code><CopyButton text={origin} className="btn btn--small" /></div></section>
      <section className="card pad"><div className="field"><label htmlFor="sites">{t.sites}</label><textarea id="sites" className="input" rows={3} spellCheck={false} autoCapitalize="none" value={s.v.text} onChange={(e) => s.set({ text: e.target.value })} /><p className="hint">{t.sitesHint}</p></div></section>
      <SaveBar s={s} />
    </>
  )
}
