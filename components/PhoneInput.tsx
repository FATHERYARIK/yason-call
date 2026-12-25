'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { homeCode, phoneSlots, typePhone } from '@/lib/phone'

type Props = { value: string; onChange: (v: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

/** A phone number that puts itself into groups. While the field is empty and in use it offers the visitor's country code; the form hears only of a number. */
export function PhoneInput({ value, onChange, ...rest }: Props) {
  const el = useRef<HTMLInputElement>(null), caret = useRef<number | null>(null), home = useRef(''), [start, setStart] = useState(''), [, again] = useState(0)
  const shown = value || start
  useLayoutEffect(() => { if (caret.current !== null && document.activeElement === el.current) el.current?.setSelectionRange(caret.current, caret.current); caret.current = null })
  function change(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.value
    const r = typePhone({ raw, caret: e.target.selectionStart ?? raw.length, before: shown, home: home.current, forward: (e.nativeEvent as InputEvent).inputType === 'deleteContentForward' })
    caret.current = r.caret
    setStart(r.empty ? r.text : '')
    if (r.empty ? value : r.text !== value) onChange(r.empty ? '' : r.text)
    again((n) => n + 1) // a letter was typed: the text stays the same, the cursor must stay too
  }
  const slots = phoneSlots(shown)
  return (
    <span className="phone"><input ref={el} type="tel" inputMode="tel" autoComplete="tel" {...rest} value={shown} onChange={change} onBlur={() => setStart('')}
      onFocus={() => {
        home.current = homeCode(navigator.language, Intl.DateTimeFormat().resolvedOptions().timeZone)
        if (!value && home.current) { const text = `+${home.current} `; caret.current = text.length; setStart(text) }
      }} />{slots && <span className="phone-slots" aria-hidden="true"><i>{shown}</i>{slots}</span>}</span>
  )
}
