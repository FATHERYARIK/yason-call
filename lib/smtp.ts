import 'server-only'
import nodemailer from 'nodemailer'
import { all, run } from './db'
import { unseal } from './keys'
import { getSettings } from './settings'
import type { Settings } from './types'

/** The mail server: from the admin's settings, else SMTP_URL and MAIL_FROM from the environment. */
export const smtpBind = (m: Pick<Settings['smtp'], 'host' | 'port' | 'user'>) => `${m.host}:${m.port}:${m.user}`
export const senderAddress = (s: Settings) => s.smtp.from || process.env.MAIL_FROM || (s.smtp.user.includes('@') ? s.smtp.user : '')
export const mailReady = (s: Settings) => !!((s.smtp.host || process.env.SMTP_URL) && senderAddress(s))

function transport(s: Settings) {
  const wait = { connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 45_000 }
  const m = s.smtp
  if (!m.host) {
    const u = new URL(process.env.SMTP_URL!), local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname)
    return nodemailer.createTransport({
      host: u.hostname.replace(/^\[|\]$/g, ''), port: Number(u.port) || (u.protocol === 'smtps:' ? 465 : 587), secure: u.protocol === 'smtps:',
      // a mail server on this very machine is reached without TLS: its certificate is for its public name
      ignoreTLS: local && u.protocol !== 'smtps:', requireTLS: !local && u.protocol !== 'smtps:',
      auth: u.username ? { user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password) } : undefined, ...wait,
    })
  }
  const pass = m.pass ? unseal(m.pass, smtpBind(m)) : ''
  if (pass === null) throw new Error('The SMTP password must be entered again')
  return nodemailer.createTransport({ host: m.host, port: m.port, secure: m.secure, requireTLS: !m.secure, auth: m.user ? { user: m.user, pass } : undefined, tls: { minVersion: 'TLSv1.2' }, ...wait })
}

type Letter = { to: string; subject: string; html: string; text: string; ics?: string | null; method?: string | null; thread?: string }
export async function sendLetter(s: Settings, l: Letter) {
  const t = transport(s)
  try {
    const address = senderAddress(s), name = s.texts[s.brand.langs[0]].host || s.brand.name
    const ref = l.thread ? `<${l.thread}@${address.split('@')[1]}>` : undefined
    await t.sendMail({
      from: { name, address }, to: l.to, subject: l.subject, html: l.html, text: l.text,
      ...(ref ? { references: ref, inReplyTo: ref } : {}), headers: { 'Auto-Submitted': 'auto-generated' },
      ...(l.ics ? { icalEvent: { method: l.method ?? 'REQUEST', filename: 'invite.ics', content: l.ics } } : {}),
    })
  } finally { t.close() }
}

type MailRow = { id: number; callId: number; recipient: string; subject: string; html: string; body: string; ics: string | null; icsMethod: string | null; attempts: number }
const PAUSE_MIN = [1, 3, 10, 30, 60, 180, 360, 720]
const g = globalThis as unknown as { __sending?: boolean; __again?: boolean }

/** Sends what is due, one by one. Never two at once; a call while it runs makes it look again at the end. */
export async function sendDue() {
  if (g.__sending) { g.__again = true; return }
  g.__sending = true
  try {
    do {
      g.__again = false
      const s = getSettings()
      run('UPDATE mails SET failedAt = ?, error = ? WHERE sentAt IS NULL AND failedAt IS NULL AND expiresAt < ?', [Date.now(), 'expired', Date.now()])
      if (!mailReady(s)) return
      for (const m of all<MailRow>('SELECT id, callId, recipient, subject, html, body, ics, icsMethod, attempts FROM mails WHERE sentAt IS NULL AND failedAt IS NULL AND nextAt <= ? ORDER BY id LIMIT 20', [Date.now()])) {
        // counted before the try: a crash in the middle cannot make it send for ever
        run('UPDATE mails SET attempts = attempts + 1, nextAt = ? WHERE id = ?', [Date.now() + (PAUSE_MIN[m.attempts] ?? 720) * 6e4, m.id])
        try {
          await sendLetter(s, { to: m.recipient, subject: m.subject, html: m.html, text: m.body, ics: m.ics, method: m.icsMethod, thread: `call-${m.callId}` })
          run('UPDATE mails SET sentAt = ?, error = NULL WHERE id = ?', [Date.now(), m.id])
        } catch (e) {
          const err = e as { responseCode?: number; message?: string; code?: string }
          const text = String(err.message ?? e).slice(0, 400)
          // 5xx about the recipient is final; a refused login or a dead server may be mended
          const final = m.attempts + 1 >= PAUSE_MIN.length || (err.code === 'EENVELOPE' && (err.responseCode ?? 0) >= 500)
          run('UPDATE mails SET error = ?, failedAt = ? WHERE id = ?', [text, final ? Date.now() : null, m.id])
          console.error(`[mail] ${m.id} attempt ${m.attempts + 1}: ${text.replace(/[^\s<>@]+@/g, '…@')}`) // no addresses in the log
        }
      }
    } while (g.__again)
  } finally { g.__sending = false }
}
/** after a change: the letter goes at once, the answer to the visitor does not wait for it */
export const kickMail = () => { setTimeout(() => sendDue().catch((e) => console.error('[mail]', e)), 0) }
