'use client'

import { useState } from 'react'
import { post, useLang, useT } from '@/components/ui'
import { useA } from './kit'

const Field = ({ name, label, hint, ...rest }: { name: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} className="input" required aria-describedby={hint ? `${name}-h` : undefined} {...rest} />{hint && <p className="hint" id={`${name}-h`}>{hint}</p>}</div>
)
/** `sso`: the owner's other site lets them in here (lib/sso.ts), and the password is only the way round when that site is down. */
export function AuthForm({ mode, next, needCode, sso }: { mode: 'login' | 'setup'; next: string; needCode?: boolean; sso?: { name: string; failed: boolean } }) {
  const d = useT(), a = useA(), lang = useLang(), [bad, setBad] = useState(''), [busy, setBusy] = useState(false), [typed, setTyped] = useState(!sso)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true); setBad('')
    const r = await post('/api/auth', { action: mode, ...Object.fromEntries(new FormData(e.currentTarget)), lang, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
    if (r.ok) { location.replace(next); return }
    setBusy(false); setBad(d.errors[r.error])
  }
  const t = mode === 'login' ? a.login : a.setup
  if (sso && !typed) return (
    <div className="card auth">
      <h1>{t.title}</h1>
      {sso.failed && <p className="note note--red" role="alert">{a.login.ssoFailed(sso.name)}</p>}
      <div className="auth-ways">
        <a className="btn btn--main btn--big" href={`/api/sso?to=${encodeURIComponent(next)}`}>{a.login.sso(sso.name)}</a>
        <button type="button" className="btn btn--bare" onClick={() => setTyped(true)}>{a.login.byPassword}</button>
      </div>
    </div>
  )
  return (
    <form className="card auth" onSubmit={submit}>
      <div><h1>{t.title}</h1>{mode === 'setup' && <p className="muted" style={{ marginTop: 8 }}>{a.setup.text}</p>}</div>
      {needCode && <Field name="code" label={a.setup.code} autoComplete="off" inputMode="text" autoFocus />}
      <Field name="email" type={mode === 'setup' ? 'email' : 'text'} label={t.email} hint={mode === 'setup' ? a.setup.emailHint : undefined} autoComplete="username" autoFocus={!!sso} autoCapitalize="none" spellCheck={false} />
      <Field name="password" type="password" label={t.password} hint={mode === 'setup' ? a.setup.passwordHint : undefined} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'setup' ? 10 : undefined} />
      {bad && <p className="note note--red" role="alert">{bad}</p>}
      <button className="btn btn--main btn--big" disabled={busy} data-busy={busy || undefined}>{t.submit}</button>
    </form>
  )
}
