'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Icon, LangSwitch, Select, Switch, toast, useT } from '@/components/ui'
import type { AdminSettings } from '@/lib/admin'
import { onAccent } from '@/lib/color'
import type { Lang } from '@/lib/time'
import { CHANNELS, channelName, LANGS, LIMITS, type Need, type Result, type Settings, type ThemeChoice } from '@/lib/types'
import { publicDict } from '@/locales/public'
import { SaveBar, signOut, useA, useAct, useSection } from './kit'

type InputProps = { label: string; hint?: string; value: string; onChange: (v: string) => void; area?: number } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>
function Input({ label, hint, value, onChange, area, ...rest }: InputProps) {
  const id = useId()
  return <div className="field"><label htmlFor={id}>{label}</label>{area ? <textarea id={id} className="input" rows={area} maxLength={rest.maxLength} value={value} onChange={(e) => onChange(e.target.value)} /> : <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />}{hint && <p className="hint">{hint}</p>}</div>
}

/** A picture chosen from the device, with a look at it on the ground it will stand on. `drawn`: what is shown while there is no own one. */
function Picture({ kind, label, hint, value, onChange, dark, drawn }: { kind: 'logo' | 'logoDark' | 'photo' | 'icon' | 'share'; label: string; hint?: string; value: string; onChange: (name: string) => void; dark?: boolean; drawn?: string }) {
  const t = useA().settings, d = useT(), input = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false)
  async function up(f: File | undefined) {
    if (!f) return
    setBusy(true)
    const r: Result<{ name: string }> = f.size > 6 * 1024 * 1024 ? { ok: false, error: 'file' } : await fetch(`/api/admin/upload?kind=${kind}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: f }).then((x) => x.json()).catch(() => ({ ok: false, error: 'offline' }))
    setBusy(false)
    if (input.current) input.current.value = ''
    if (r.ok) onChange(r.data.name); else toast(d.errors[r.error], true)
  }
  return (
    <div className="field"><span className="label">{label}</span>
      <div className="pic"><span className={`pic-view${kind === 'photo' ? ' pic-view--round' : kind === 'share' ? ' pic-view--full' : kind === 'icon' ? ' pic-view--square' : ''}${dark ? ' is-dark' : ''}`}>{value || drawn ? <img src={value ? `/files/${value}` : drawn} alt="" /> : <Icon name={kind === 'photo' ? 'people' : 'upload'} />}</span>
        <div className="acts"><button type="button" className="btn btn--small" disabled={busy} data-busy={busy || undefined} onClick={() => input.current?.click()}>{value ? t.replace : t.upload}</button>{value && <button type="button" className="btn btn--small btn--bare" onClick={() => onChange('')}>{t.remove}</button>}</div>
        <input ref={input} type="file" hidden accept="image/svg+xml,image/png,image/webp,image/jpeg,image/avif" onChange={(e) => up(e.target.files?.[0])} /></div>
      <p className="hint">{hint ? `${hint}. ` : ''}{t.fileHint}</p></div>
  )
}

const SWATCHES = ['#4268ba', '#0f766e', '#2f7d4f', '#b4531c', '#b23a48', '#7a4fb5', '#1f2937']
function Brand({ stored }: { stored: Settings['brand'] }) {
  const a = useA(), t = a.settings, d = useT(), s = useSection('brand', stored), { v, set } = s, [hex, setHex] = useState(v.accent)
  const color = (c: string) => { setHex(c); if (/^#[0-9a-f]{6}$/i.test(c)) set({ accent: c.toLowerCase() }) }
  return (
    <>
      <section className="card pad">
        <Input label={t.name} hint={t.nameHint} value={v.name} maxLength={60} onChange={(name) => set({ name })} />
        <Input label={t.site} hint={t.siteHint} type="url" inputMode="url" placeholder="https://" value={v.site} maxLength={300} onChange={(site) => set({ site })} />
        <div className="two"><Picture kind="logo" label={t.logo} value={v.logo} onChange={(logo) => set({ logo })} /><Picture kind="logoDark" dark label={t.logoDark} hint={t.logoDarkHint} value={v.logoDark} onChange={(logoDark) => set({ logoDark })} /></div>
        <Picture kind="photo" label={t.photo} value={v.photo} onChange={(photo) => set({ photo })} />
        <div className="two"><Picture kind="icon" label={t.icon} hint={t.iconHint} drawn={`/icon.svg?${stored.accent.slice(1)}`} value={v.icon} onChange={(icon) => set({ icon })} /><Picture kind="share" label={t.share} hint={t.shareHint} drawn={`/share.png?${stored.accent.slice(1)}${stored.logo}${stored.icon}`} value={v.share} onChange={(share) => set({ share })} /></div>
      </section>
      <section className="card pad">
        <div className="field"><span className="label">{t.accent}</span><div className="swatches">{SWATCHES.map((c) => <button key={c} type="button" className="swatch" style={{ background: c, color: onAccent(c) }} aria-label={c} aria-pressed={v.accent === c} onClick={() => color(c)}>{v.accent === c && <Icon name="check" />}</button>)}
          <label className="swatch swatch--own" style={{ background: v.accent }}><input type="color" value={v.accent} aria-label={t.accent} onChange={(e) => color(e.target.value)} /></label><input className="input hex" value={hex} maxLength={7} spellCheck={false} aria-label="HEX" onChange={(e) => color(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)} /></div>
          <span className="btn btn--main" aria-hidden="true" style={{ alignSelf: 'start', background: v.accent, borderColor: v.accent, color: onAccent(v.accent), pointerEvents: 'none' }}>{d.book.submit}</span></div>
        <div className="field"><span className="label">{t.theme}</span><div className="chips">{(['auto', 'light', 'dark'] as ThemeChoice[]).map((x) => <button key={x} type="button" className="chip" aria-pressed={v.theme === x} onClick={() => set({ theme: x })}>{d.theme[x]}</button>)}</div></div>
        <div className="field"><span className="label">{t.langs}</span><div className="chips">{[...v.langs, ...LANGS.filter((l) => !v.langs.includes(l))].map((l) => <button key={l} type="button" className="chip" aria-pressed={v.langs.includes(l)} onClick={() => { const n = v.langs.includes(l) ? v.langs.filter((x) => x !== l) : [...v.langs, l]; if (n.length) set({ langs: n }) }}>{publicDict[l].langName}{v.langs[0] === l && v.langs.length > 1 && `, ${t.main}`}</button>)}</div><p className="hint">{t.langsHint}</p></div>
        <div className="two">
          <div className="field"><span className="label">{t.clock}</span><div className="chips">{(['24', '12'] as const).map((x) => <button key={x} type="button" className="chip" aria-pressed={v.clock === x} onClick={() => set({ clock: x })}>{x === '24' ? '15:30' : '3:30 pm'}</button>)}</div></div>
          <div className="field"><span className="label">{t.weekFrom}</span><div className="chips">{([1, 7] as const).map((x) => <button key={x} type="button" className="chip" aria-pressed={v.week === x} onClick={() => set({ week: x })}>{x === 1 ? t.monday : t.sunday}</button>)}</div></div>
        </div>
      </section>
      <SaveBar s={s} />
    </>
  )
}

function Texts({ stored, langs }: { stored: Settings['texts']; langs: Lang[] }) {
  const t = useA().settings, s = useSection('texts', stored), [l, setL] = useState(langs[0]), v = s.v[l], put = (p: Partial<typeof v>) => s.setV((x) => ({ ...x, [l]: { ...x[l], ...p } }))
  return (
    <>
      <section className="card pad">
        {langs.length > 1 && <div className="seg" role="group" style={{ alignSelf: 'start' }}>{langs.map((x) => <button key={x} type="button" aria-pressed={x === l} onClick={() => setL(x)}>{publicDict[x].langName}</button>)}</div>}
        <Input label={t.host} value={v.host} maxLength={80} onChange={(host) => put({ host })} /><Input label={t.role} hint={t.roleHint} value={v.role} maxLength={120} onChange={(role) => put({ role })} />
        <Input label={t.title} value={v.title} maxLength={100} onChange={(title) => put({ title })} /><Input area={3} label={t.intro} value={v.intro} maxLength={600} onChange={(intro) => put({ intro })} />
        <Input area={3} label={t.topics} hint={t.topicsHint} value={v.topics.join('\n')} maxLength={400} onChange={(x) => put({ topics: x.split('\n') })} />
      </section>
      <section className="card pad"><Input area={6} label={t.ownPrivacy} hint={t.ownPrivacyHint} value={v.privacy} maxLength={LIMITS.privacy} onChange={(privacy) => put({ privacy })} /></section>
      <SaveBar s={s} />
    </>
  )
}

function FormTab({ stored, room }: { stored: Settings['form']; room: Settings['room'] }) {
  const a = useA(), t = a.settings, d = useT(), s = useSection('form', stored), r = useSection('room', room), { v, set } = s, [way, setWay] = useState(''), own = v.channels.filter((c) => !(CHANNELS as readonly string[]).includes(c))
  const channels = (l: string[]) => { const known = CHANNELS.filter((c) => l.includes(c)), rest = l.filter((c) => !(CHANNELS as readonly string[]).includes(c)); if (l.length) set({ channels: [...known, ...rest] }) }
  const add = () => { const x = way.replace(/\s+/g, ' ').trim(); setWay(''); if (x && ![...v.channels, ...CHANNELS.map((c) => d.channel[c])].some((c) => c.toLowerCase() === x.toLowerCase())) channels([...v.channels, x]) }
  const need = (k: 'phone' | 'channel' | 'comment', label: string, hint?: string) => <div className="field"><span className="label">{label}</span><div className="chips">{(['required', 'optional', 'off'] as Need[]).map((n) => <button key={n} type="button" className="chip" aria-pressed={v[k] === n} onClick={() => set({ [k]: n })}>{t.need[n]}</button>)}</div>{hint && <p className="hint">{hint}</p>}</div>
  const both = { dirty: s.dirty || r.dirty, busy: s.busy || r.busy, undo: () => { s.undo(); r.undo() }, save: async () => { if (s.dirty) await s.save(); if (r.dirty) await r.save() } }
  return (
    <>
      <section className="card pad">{need('phone', t.phone, t.phoneHint)}{need('channel', t.channel)}
        {v.channel !== 'off' && <div className="field"><span className="label">{t.channels}</span><div className="chips">{[...CHANNELS, ...own].map((c) => <button key={c} type="button" className="chip" aria-pressed={v.channels.includes(c)} onClick={() => channels(v.channels.includes(c) ? v.channels.filter((x) => x !== c) : [...v.channels, c])}>{channelName(c, d.channel)}</button>)}</div>
          {own.length < LIMITS.ownChannels && <div className="addway"><input className="input" value={way} maxLength={LIMITS.channel} placeholder={t.ownChannel} aria-label={t.ownChannel} onChange={(e) => setWay(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><button type="button" className="btn" disabled={!way.trim()} onClick={add}>{a.add}</button></div>}<p className="hint">{t.ownChannelHint}</p></div>}
        {need('comment', t.comment)}</section>
      <section className="card pad"><Switch label={t.consent} hint={t.consentHint} checked={v.consent} onChange={(consent) => set({ consent })} /><Input label={t.privacy} hint={t.privacyHint} type="url" inputMode="url" placeholder="https://" value={v.privacyUrl} maxLength={300} onChange={(privacyUrl) => set({ privacyUrl })} /></section>
      <section className="card pad"><div className="field" style={{ maxWidth: 280 }}><span className="label">{t.people}</span><Select label={t.people} value={r.v.maxPeople} options={[2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => ({ value: n, label: String(n) }))} onChange={(maxPeople) => r.set({ maxPeople })} /></div></section>
      <SaveBar s={both} />
    </>
  )
}

function Mail({ notify, smtp, env, ready }: { notify: Settings['notify']; smtp: AdminSettings['smtp']; env: boolean; ready: boolean }) {
  const a = useA(), t = a.settings, n = useSection('notify', notify), m = useSection('smtp', { ...smtp, pass: '' }), { act, busy } = useAct(), [bad, setBad] = useState('')
  const moved = smtp.hasPass && !m.v.pass && !!m.v.user && (m.v.host !== smtp.host || m.v.port !== smtp.port || m.v.user !== smtp.user)
  const both = { dirty: n.dirty || m.dirty, busy: n.busy || m.busy, undo: () => { n.undo(); m.undo(); setBad('') }, save: async () => { if (n.dirty) await n.save(); if (m.dirty) { const r = await m.save(['password']); setBad(r.ok ? '' : t.repass) } } }
  const test = async () => { setBad(''); const r = await act<{ to: string }>('test', {}, { quiet: ['smtp'] }); if (r.ok) toast(t.testOk(r.data.to)); else setBad(`${t.testBad}${r.detail ? `: ${r.detail}` : ''}`) }
  return (
    <>
      <section className="card pad"><Input label={t.notify} hint={t.notifyHint} type="email" inputMode="email" value={n.v.email} maxLength={254} onChange={(email) => n.set({ email })} />
        <div className="field" style={{ maxWidth: 280 }}><span className="label">{t.hostBefore}</span><Select label={t.hostBefore} value={n.v.hostMinutes} options={[0, 5, 10, 15, 30, 60].map((x) => ({ value: x, label: t.min(x) }))} onChange={(hostMinutes) => n.set({ hostMinutes })} /></div>
        <div><h2>{t.guests}</h2><Switch label={t.day} checked={n.v.guestDay} onChange={(guestDay) => n.set({ guestDay })} /><Switch label={t.hour} checked={n.v.guestHour} onChange={(guestHour) => n.set({ guestHour })} /></div></section>
      <section className="card pad"><div><h2>{t.smtp}</h2><p className="hint">{env ? t.smtpEnv : t.smtpText}</p></div>
        <div className="two"><Input label={t.server} placeholder="smtp.example.com" spellCheck={false} autoCapitalize="none" value={m.v.host} maxLength={200} onChange={(host) => m.set({ host })} /><Input label={t.port} inputMode="numeric" value={String(m.v.port || '')} maxLength={5} onChange={(p) => { const port = Number(p.replace(/\D/g, '')) || 0; m.set({ port, ...(port === 465 ? { secure: true } : port === 587 ? { secure: false } : {}) }) }} />
          <Input label={t.user} spellCheck={false} autoCapitalize="none" autoComplete="off" value={m.v.user} maxLength={254} onChange={(user) => m.set({ user })} /><Input label={t.pass} type="password" autoComplete="new-password" hint={moved ? t.repass : smtp.hasPass ? t.passKept : undefined} value={m.v.pass} maxLength={500} onChange={(pass) => m.set({ pass })} />
          <Input label={t.from} hint={t.fromHint} type="email" inputMode="email" value={m.v.from} maxLength={254} onChange={(from) => m.set({ from })} /></div>
        <Switch label={t.secure} hint={t.secureHint} checked={m.v.secure} onChange={(secure) => m.set({ secure })} />
        {bad && <p className="note note--red" role="alert">{bad}</p>}
        <div className="acts"><button type="button" className="btn" disabled={!ready || both.dirty || !!busy} data-busy={busy || undefined} onClick={test}><Icon name="send" />{t.test}</button>{both.dirty && <p className="hint" style={{ alignSelf: 'center' }}>{t.testSave}</p>}</div></section>
      <SaveBar s={both} />
    </>
  )
}

function Access({ sso }: { sso: string }) {
  const a = useA(), t = a.settings, { act, busy } = useAct(), [f, setF] = useState({ old: '', next: '' }), [bad, setBad] = useState(''), d = useT()
  return (
    <>
      <section className="card pad"><form className="col" onSubmit={async (e) => { e.preventDefault(); setBad(''); const r = await act('password', f, { ok: sso ? t.changedShared : t.changed, quiet: ['login', 'password', 'easy', 'many'] }); if (r.ok) setF({ old: '', next: '' }); else setBad(r.error === 'login' ? t.badOld : d.errors[r.error]) }}>
        <h2>{t.password}</h2><Input label={t.old} type="password" autoComplete="current-password" required value={f.old} onChange={(old) => setF({ ...f, old })} /><Input label={t.fresh} hint={a.setup.passwordHint} type="password" autoComplete="new-password" minLength={10} required value={f.next} onChange={(next) => setF({ ...f, next })} />
        {bad && <p className="note note--red" role="alert">{bad}</p>}<button className="btn btn--main" style={{ alignSelf: 'start' }} disabled={!!busy} data-busy={busy || undefined}>{a.save}</button></form></section>
      <section className="card pad"><h2>{t.adminLang}</h2><div className="acts"><LangSwitch langs={LANGS} /></div></section>
      <section className="card pad"><h2>{t.sessions}</h2><p className="hint">{sso ? t.outAllShared(sso) : t.outAllHint}</p><button type="button" className="btn" style={{ alignSelf: 'start' }} onClick={() => signOut(true)}><Icon name="exit" />{t.outAll}</button></section>
    </>
  )
}

export function SettingsTab({ tab, s, env, ready, sso }: { tab: string; s: AdminSettings; env: boolean; ready: boolean; sso: string }) {
  // the row of tabs scrolls on a narrow phone: the open one is always in sight
  useEffect(() => { document.querySelector('.tabs [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [])
  return tab === 'texts' ? <Texts stored={s.texts} langs={s.brand.langs} /> : tab === 'form' ? <FormTab stored={s.form} room={s.room} /> : tab === 'mail' ? <Mail notify={s.notify} smtp={s.smtp} env={env} ready={ready} /> : tab === 'access' ? <Access sso={sso} /> : <Brand stored={s.brand} />
}
