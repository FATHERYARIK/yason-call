import type { Metadata } from 'next'
import Form from 'next/form'
import Link from 'next/link'
import { TONE } from '@/components/admin/Calls'
import { Icon } from '@/components/ui/icons'
import { history, isStatus } from '@/lib/admin'
import { requireUser } from '@/lib/auth'
import { pageContext, wordsFor } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { lengthWords, shortWords } from '@/lib/time'
import { adminDict } from '@/locales/admin'

export async function generateMetadata(): Promise<Metadata> { return { title: adminDict[(await pageContext()).lang].nav.history } }
export default async function Page({ searchParams }: PageProps<'/admin/history'>) {
  await requireUser('/admin/history')
  const p = await searchParams, q = typeof p.q === 'string' ? p.q.trim().slice(0, 100) : '', status = typeof p.status === 'string' && isStatus(p.status) ? p.status : '', page = Math.min(9999, Math.max(1, Number(p.page) || 1))
  const { lang } = await pageContext(), a = adminDict[lang], t = a.history, tz = getSettings().schedule.tz, h = history({ q, status, page })
  const to = (o: { status?: string; page?: number }) => { const u = new URLSearchParams(); if (q) u.set('q', q); const s = o.status ?? status; if (s) u.set('status', s); if (o.page && o.page > 1) u.set('page', String(o.page)); return `/admin/history${u.size ? `?${u}` : ''}` }
  return (
    <>
      <header className="adm-head"><div><h1>{a.nav.history}</h1><p className="muted">{t.total(h.total)}</p></div></header>
      <div className="filters">
        <Form action="/admin/history" className="find"><input className="input" type="search" name="q" key={q} defaultValue={q} placeholder={t.search} aria-label={a.search} autoComplete="off" />{status && <input type="hidden" name="status" value={status} />}<button className="btn">{a.search}</button></Form>
        <nav className="seg" aria-label={a.nav.filter}>{(['', 'done', 'noshow', 'cancelled'] as const).map((s) => <Link key={s} href={to({ status: s })} aria-current={status === s ? 'true' : undefined}>{s ? a.status[s] : t.all}</Link>)}</nav>
      </div>
      {h.items.length ? (
        <ul className="card lines">{h.items.map((c) => (
          <li key={c.id} className="line"><Link className="line-main line-main--row" href={`/admin/calls/${c.id}`}>
            <span className="line-date num">{shortWords(new Date(c.startsAt), tz, lang)}</span>
            <span className="line-who"><b>{c.name || c.title || wordsFor(lang).room.instant}</b>{c.comment && <span className="line-text">{c.comment}</span>}</span>
            <span className="line-end">{c.talked >= 6e4 && <span className="muted">{t.talked} {lengthWords(Math.round(c.talked / 6e4), lang)}</span>}<span className={`pill${TONE[c.status] ? ` pill--${TONE[c.status]}` : ''}`}>{a.status[c.status]}</span></span>
          </Link></li>
        ))}</ul>
      ) : <div className="card empty"><Icon name="history" /><h2>{q || status ? t.noneFound : t.none}</h2>{!q && !status && <p>{t.noneText}</p>}</div>}
      {h.pages > 1 && <nav className="acts" aria-label={a.nav.pages} style={{ justifyContent: 'center' }}>{page > 1 && <Link className="btn" href={to({ page: page - 1 })}><Icon name="left" />{t.newer}</Link>}{page < h.pages && <Link className="btn" href={to({ page: page + 1 })}>{t.more}<Icon name="right" /></Link>}</nav>}
    </>
  )
}
