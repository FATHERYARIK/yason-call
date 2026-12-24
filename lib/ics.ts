/** A calendar event (RFC 5545), so an invitation lands in Google, Apple or Outlook calendars and follows a move. */
export type Ics = {
  method: 'REQUEST' | 'CANCEL' | 'PUBLISH'; uid: string; seq: number; start: number; end: number; stamp: number
  title: string; text: string; url: string; organizer: { name: string; email: string }; attendee?: { name: string; email: string }
  /** not agreed yet: calendars show such an event paler */
  tentative?: boolean
}
const time = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '')
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const param = (s: string) => `"${s.replace(/["\r\n]/g, ' ')}"`
/** lines are at most 75 bytes, cut between characters */
function fold(line: string) {
  const out: string[] = []
  let cur = '', size = 0
  for (const ch of line) {
    const n = Buffer.byteLength(ch)
    if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0 }
    cur += ch; size += n
  }
  out.push(cur)
  return out.join('\r\n ')
}
export function ics(e: Ics) {
  const cancel = e.method === 'CANCEL'
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Yason Call//EN', 'CALSCALE:GREGORIAN', `METHOD:${e.method}`,
    'BEGIN:VEVENT', `UID:${e.uid}`, `SEQUENCE:${e.seq}`, `DTSTAMP:${time(e.stamp)}`, `DTSTART:${time(e.start)}`, `DTEND:${time(e.end)}`,
    `SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(e.text)}`, `LOCATION:${esc(e.url)}`, `URL:${e.url}`,
    `ORGANIZER;CN=${param(e.organizer.name)}:mailto:${e.organizer.email}`,
    ...(e.attendee ? [`ATTENDEE;CN=${param(e.attendee.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${e.attendee.email}`] : []),
    `STATUS:${cancel ? 'CANCELLED' : e.tentative ? 'TENTATIVE' : 'CONFIRMED'}`, 'TRANSP:OPAQUE',
    ...(cancel ? [] : ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:-PT15M', 'END:VALARM']),
    'END:VEVENT', 'END:VCALENDAR', '',
  ].map((l) => fold(l)).join('\r\n')
}
