'use client'

import { useT } from '@/components/ui'

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const t = useT()
  return <main className="page"><div className="card my"><h1>{t.errors.server}</h1><button type="button" className="btn btn--main" onClick={reset}>{t.retry}</button></div></main>
}
