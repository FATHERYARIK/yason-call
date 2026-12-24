import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Card } from '@/components/admin/Card'
import { Refresh } from '@/components/admin/kit'
import { Icon } from '@/components/ui/icons'
import { card } from '@/lib/admin'
import { currentUser, requireUser } from '@/lib/auth'
import { pageContext } from '@/lib/page'
import { getSettings } from '@/lib/settings'
import { adminDict } from '@/locales/admin'

export async function generateMetadata({ params }: PageProps<'/admin/calls/[id]'>): Promise<Metadata> {
  const c = (await currentUser()) && card(Number((await params).id) || 0)
  return { title: (c && (c.name || c.title)) || adminDict[(await pageContext()).lang].nav.calls }
}
export default async function Page({ params }: PageProps<'/admin/calls/[id]'>) {
  const { id } = await params
  await requireUser(`/admin/calls/${id}`)
  const c = /^\d{1,15}$/.test(id) ? card(Number(id)) : null
  if (!c) notFound()
  const { lang } = await pageContext()
  return <><Refresh seconds={20} /><Link className="backlink" href="/admin"><Icon name="left" />{adminDict[lang].card.back}</Link><Card card={c} tz={getSettings().schedule.tz} /></>
}
