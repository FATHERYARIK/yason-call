/** Letters. g… go to the guest, h… to the host. `when` is the day and time in the reader's own zone. */
const en = {
  hello: (name: string) => `Hello, ${name}!`,
  when: 'When', length: 'Length', topic: 'Topic', name: 'Name', email: 'Email', phone: 'Phone', reach: 'Reach by', was: 'Was', offered: 'Offered', reason: 'Reason', message: 'Message',
  join: 'Join the call', manage: 'Move or cancel', open: 'Open in the admin', fallback: 'If the button does not work, open this link:', auto: 'You get this letter because this address was given when booking a call.',
  roomHint: 'The call opens in the browser, nothing to install. The room opens 15 minutes before the start.',
  event: (host: string) => `Call with ${host}`, unconfirmed: 'to be confirmed', state: 'Status, joining, moving and cancelling',
  gReceived: { subject: (w: string) => `Request received: ${w}`, title: 'Request received', text: 'Thank you! The time is held for you. As soon as it is confirmed, you will get another letter with the link to the call.' },
  gConfirmed: { subject: (w: string) => `The call is booked: ${w}`, title: 'The call is booked', text: 'Everything is set. The invitation is attached: add it to your calendar.' },
  gMoved: { subject: (w: string) => `The call has been moved: ${w}`, title: 'The call has been moved', text: 'Here is the new time. The link to the call is the same.' },
  gProposed: { subject: (w: string) => `Another time is offered: ${w}`, title: 'Does another time work for you?', text: 'The time you picked does not suit the host. Please accept the new one or pick any other.', accept: 'Answer' },
  gNudge: { subject: (w: string) => `Waiting for your answer: ${w}`, title: 'The new time is not agreed yet', text: 'We offered another time for the call and have not heard from you. Does it work?', accept: 'Answer' },
  gCancelled: { subject: (w: string) => `The call is cancelled: ${w}`, title: 'The call is cancelled', text: 'You can book another time whenever it suits you.', again: 'Pick another time' },
  gExpired: { subject: (w: string) => `The call will not take place: ${w}`, title: 'The time was not agreed', text: 'We did not manage to agree on the time, so the booking is closed. You can book a new one.', again: 'Pick another time' },
  gDay: { subject: (w: string) => `Reminder: call ${w}`, title: 'A reminder about the call', text: 'The call is coming up. If your plans have changed, please move or cancel it.' },
  gHour: { subject: (w: string) => `The call starts soon: ${w}`, title: 'The call starts soon', text: 'Check your microphone and camera in advance: the room opens 15 minutes before the start.' },
  hNew: { subject: (n: string, w: string) => `New call: ${n}, ${w}`, title: 'New booking' },
  hPending: { subject: (n: string, w: string) => `Confirm the call: ${n}, ${w}`, title: 'A booking is waiting for your answer' },
  hAccepted: { subject: (n: string, w: string) => `${n} agreed to the new time: ${w}`, title: 'The new time is agreed' },
  hMoved: { subject: (n: string, w: string) => `${n} moved the call: ${w}`, title: 'The guest has moved the call' },
  hCancelled: { subject: (n: string, w: string) => `${n} cancelled the call: ${w}`, title: 'The guest has cancelled the call' },
  hExpired: { subject: (n: string, w: string) => `No answer from ${n}: ${w}`, title: 'The guest did not answer, the booking is closed' },
  hWaiting: { subject: (n: string) => `${n} is waiting in the room`, title: 'A guest is waiting in the room' },
  hSoon: { subject: (n: string, w: string) => `Soon: ${n}, ${w}`, title: 'The call starts soon' },
  test: { subject: 'Mail works', title: 'Mail works', text: 'This is a test letter. Letters to guests go the same way.' },
}
export type MailDict = typeof en
export default en
