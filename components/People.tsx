'use client'

import { useEffect, useState } from 'react'
import { Icon, useT } from '@/components/ui'

/** How many people are in the call now, for those who are about to join. Looks again every ten seconds while the page is seen. */
export function People({ code, now }: { code: string; now: number }) {
  const t = useT().room, [n, setN] = useState(now)
  useEffect(() => {
    let on = true
    const look = async () => {
      if (document.visibilityState !== 'visible') return
      const r = await fetch(`/api/room/${code}`, { cache: 'no-store' }).then((x) => x.json()).catch(() => null)
      if (on && r?.ok) setN(r.data.people)
    }
    const timer = setInterval(look, 10_000)
    document.addEventListener('visibilitychange', look)
    void look()
    return () => { on = false; clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [code])
  return <p className={`people${n ? ' is-on' : ''}`} role="status"><Icon name="people" />{t.inside(n)}</p>
}
