import { callByCode } from '@/lib/calls'
import { NO_STORE } from '@/lib/http'
import { ics } from '@/lib/ics'
import { readManageKey } from '@/lib/keys'
import { calendarEvent } from '@/lib/letters'
import { getSettings } from '@/lib/settings'

/** The booking as a file for Apple Calendar, Outlook and others. */
export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const code = readManageKey((await params).key), c = code ? callByCode(code) : undefined
  if (!c || (c.status !== 'confirmed' && c.status !== 'pending')) return new Response('Not found', { status: 404, headers: NO_STORE })
  return new Response(ics({ ...calendarEvent(getSettings(), c, 'PUBLISH', Date.now()), attendee: undefined }), {
    headers: { ...NO_STORE, 'Content-Type': 'text/calendar; charset=utf-8', // inline: an iPhone then offers to add the event right away, other browsers save the file all the same
      'Content-Disposition': 'inline; filename="call.ics"' },
  })
}
