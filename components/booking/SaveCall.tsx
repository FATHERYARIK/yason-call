'use client'

import { useEffect, useState } from 'react'
import { CopyButton, Icon, useT } from '@/components/ui'
import type { SaveLinks } from '@/lib/types'

/** What a guest takes along: the call in their calendar and the link to its page, copied or sent to themselves. */
export function SaveCall({ save, embed }: { save: SaveLinks; embed?: boolean }) {
  const t = useT().my, [share, setShare] = useState(false)
  useEffect(() => { setShare(typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches) }, [])
  return (
    <div className="save">
      <div>
        <p className="label">{t.calendar}</p>
        <div className="save-row">
          <a className="btn" href={save.google} target="_blank" rel="noopener noreferrer"><Icon name="calendar" />{t.google}</a>
          <a className="btn" href={save.file} target={embed ? '_blank' : undefined} rel="noopener"><Icon name="download" />{t.file}</a>
        </div>
      </div>
      <div>
        <p className="label">{t.link}</p>
        <div className="save-row">
          <CopyButton text={save.page} label={t.copyLink} />
          {share && <button type="button" className="btn" onClick={() => { navigator.share({ title: t.title, url: save.page }).catch(() => { /* closed without a choice */ }) }}><Icon name="share" />{t.share}</button>}
          {embed && <a className="btn btn--bare" href={save.page} target="_blank" rel="noopener">{t.openPage}<Icon name="out" /></a>}
        </div>
        <p className="hint">{t.linkHint}</p>
      </div>
    </div>
  )
}
