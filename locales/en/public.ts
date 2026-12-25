import type { ErrorCode, KnownChannel } from '@/lib/types'

/** Guests' pages. */
const en = {
  langName: 'English', language: 'Language',
  close: 'Close', back: 'Back', copy: 'Copy', copied: 'Copied', retry: 'Try again', loading: 'Loading', optional: 'optional', next: 'Next',
  /** the words of a new install, until the owner writes their own */
  heading: 'Book a call', intro: 'Pick a time that suits you. The video call opens in the browser, nothing to install.',
  theme: { label: 'Theme', auto: 'As on the device', light: 'Light', dark: 'Dark' },
  channel: { telegram: 'Telegram', whatsapp: 'WhatsApp', max: 'MAX', phone: 'Phone', email: 'Email' } as Record<KnownChannel, string>,
  errors: {
    taken: 'This time has just been taken. Please pick another one.', closed: 'Booking is closed at the moment.', invalid: 'Something is wrong with the form. Reload the page and try again.',
    name: 'Please enter your name', email: 'Please check the email address', phone: 'Please enter the number with the country code', channel: 'Pick how to reach you', handle: 'Please enter how to find you there', comment: 'A few words about the topic, please',
    consent: 'We need your consent to book the call', time: 'Pick a time', many: 'Too many attempts. Please wait a few minutes.', notFound: 'We could not find this page. Check the link in your email.',
    state: 'The booking has changed in the meantime. Reload the page.', early: 'The room opens 15 minutes before the start.', over: 'This call is over.', locked: 'The host has closed the room to new people.',
    removed: 'The host has removed you from the call.', full: 'The room is full.', video: 'Video is not available right now. Please contact the host.', server: 'Something went wrong. Please try again.',
    auth: 'Please sign in again', login: 'Wrong login or password', setup: 'Wrong setup code', password: 'The password must have at least 10 characters', easy: 'This password is easy to guess. Take a few words that do not belong together.', file: 'This file does not fit', smtp: 'The mail server did not answer',
    past: 'This time has already passed', overlap: 'Another call is planned at this time', offline: 'No connection. Check the internet and try again.',
  } as Record<ErrorCode, string>,
  book: {
    video: 'Video call in the browser', length: 'Length', pickDay: 'Pick a day', prevMonth: 'Previous month', nextMonth: 'Next month', free: (n: number) => `${n} ${n === 1 ? 'time' : 'times'} free`, none: 'no free time',
    timesFor: 'Free time', noneSoon: 'There is no free time in the coming days', noneText: 'Look in again later: new times appear here as soon as they open.',
    closedTitle: 'Booking is closed', closedText: 'New times will appear here as soon as they open.',
    zone: 'Time zone', zoneSearch: 'City or zone', zoneNone: 'Nothing found', now: 'now',
    change: 'Change', name: 'Name', email: 'Email', phone: 'Phone', phoneShort: 'Please check the number: some digits are missing',
    step: (n: number, of: number) => `Step ${n} of ${of}`, askDay: 'Which day suits you?', askTime: 'What time works for you?', askTopic: 'What would you like to discuss?', askTopicHint: 'Pick one topic or several', more: 'More about it',
    askYou: 'Who gets the link to the call?', editTime: 'Change the time', night: 'Night', morning: 'Morning', noon: 'Afternoon', evening: 'Evening',
    channel: 'How can we reach you before the call?', handle: 'Telegram username', handleIn: (n: string) => `Your name or number in ${n}`, otherNumber: 'My account is on another number', comment: 'What would you like to discuss?', commentHint: 'Your project, the task, links',
    consent: ['I agree to the processing of my ', 'personal data', ' for this call'], submit: 'Book the call', send: 'Book the call', submitting: 'Booking',
  },
  my: {
    title: 'Your call', confirmed: 'The call is booked', confirmedText: (email: string) => `We have sent the details and the link to ${email}.`, confirmedPlain: 'See you at the agreed time.',
    pending: 'Request received', pendingText: 'The host will confirm the time, and you will get an email.', pendingMail: (email: string) => `The host will confirm the time, and an email will come to ${email}.`, proposed: 'Another time is offered', proposedText: 'The first time does not suit the host. Does this one work for you?',
    cancelled: 'The call is cancelled', cancelledText: 'You can book another time whenever it suits you.', done: 'The call has taken place', doneText: 'Thank you for the conversation.', noshow: 'The time of this call has passed', noshowText: 'You can book another time.',
    was: 'Was', offered: 'Offered', message: 'Message from the host', when: 'When', where: 'Where', whereText: 'Video call in the browser', topic: 'Topic', open: 'Join the call', openAt: (t: string) => `The room opens at ${t}`, openHint: 'No app needed: a browser, a microphone and a camera are enough.',
    calendar: 'Add to calendar', google: 'Google Calendar', file: 'Apple or Outlook', link: 'The link to your call', linkHint: 'Use it to join the call, move it or cancel it. It is in the email too.', copyLink: 'Copy the link', share: 'Share', openPage: 'Open the page of the call', accept: 'This time works', move: 'Pick another time', cancel: 'Cancel the call',
    moveTitle: 'Pick a new time', moveSave: 'Move the call', cancelTitle: 'Cancel the call?', cancelText: 'The time will become free again.', reason: 'Reason', keep: 'Keep the call', again: 'Book another time',
    moved: 'The call has been moved', accepted: 'The new time is agreed', saving: 'Saving',
  },
  room: {
    inside: (n: number) => (n ? `${n} ${n === 1 ? 'person is' : 'people are'} already in the call` : 'Nobody is in the call yet'),
    notYet: 'This call is not agreed yet', notYetText: 'The room opens here as soon as the host confirms the time.', toCard: 'Open the call card', leaveTitle: 'Leave or end?', leaveText: 'If you leave, the others can go on without you.', tooLong: 'The message is too long', you2: 'You are here in another window',
    micIs: 'on', micIsOff: 'off', camIs: 'on', camIsOff: 'off', askMic: 'Allow the microphone in the browser window', unheard: 'Nobody can hear you', join: 'Join', joining: 'Joining', yourName: 'Your name', camera: 'Camera', mic: 'Microphone', noCam: 'No camera found', noMic: 'No microphone found',
    denied: 'The browser has blocked the camera and the microphone', deniedText: 'Click the icon to the left of the address, allow the camera and the microphone, then reload the page. You can also join without them.',
    busy: 'The camera or the microphone is used by another app', 
    waitHost: (n: string) => `${n || 'The host'} will join soon`, waitHostText: 'You are in the room. Stay on this page.', waitGuest: 'Nobody has joined yet', waitGuestText: 'Send the link to the people you are waiting for.', waitGuestBooked: 'Your guest has the link in the email. You can send it again.', aloneAgain: 'Only you are left in the call', aloneAgainText: 'You can wait here or leave.',
    copyLink: 'Copy the link', hostTag: 'host', you: 'You', mutedTag: 'muted',
    micOn: 'Mute', micOff: 'Unmute', camOn: 'Turn the camera off', camOffBtn: 'Turn the camera on', share: 'Share the screen', shareStop: 'Stop sharing', chat: 'Chat', people: 'People', devices: 'Sound and camera', more: 'More', screenBtn: 'Share', fullBtn: 'Expand', fullOff: 'Shrink', swap: 'Swap the big and the small video', swapHint: 'Drag it anywhere. Click to swap the two videos', move: (n: string) => `Move the picture: ${n}`,
    pip: 'Mini window', pipTitle: 'Picture in picture: the call over other windows', pipRow: 'Picture in picture', pipOff: 'Close the mini window', pipNone: 'The other camera is off, there is nothing to show yet', pipFail: 'The browser did not open the mini window',
    soundBtn: 'Sound', loudBtn: 'Speaker', loud: 'Loudspeaker', isLoud: 'Loudspeaker is on', atEar: 'Quiet mode: hold the phone to your ear', routes: { speaker: 'Loudspeaker', ear: 'Earpiece', wired: 'Wired headphones', usb: 'USB headphones', bluetooth: 'Bluetooth' }, earNote: 'As in an ordinary call', blueNote: 'Headphones, a speaker, a watch', oneDevice: 'Device',
    testHint: 'A bell will ring. If you do not hear it, we will find another device.', testSound: 'Test the sound', hearBell: 'Do you hear the bell?', playsAt: (n: string) => `Testing: ${n}`, volume: 'Turn the volume up with the button on the side of the phone.', volumePc: 'Check the volume of the computer and of the speakers.', yesHear: 'Yes, I do', noHear: 'No, I don’t',
    soundGood: 'The sound works', soundGoodText: 'If you still cannot hear the other person, it is their microphone.', tellThem: 'Let them know', told: 'They know now', nowhere: 'No bell anywhere?', blueOff: 'Turn Bluetooth off: the sound may have gone to headphones or a speaker nearby.', useChrome: 'Open the call in Chrome: this browser may lose the sound of calls.', openChrome: 'Open in Chrome', again: 'Try again', where: 'Where to listen', noChoice: 'This device chooses by itself where the sound goes: plug headphones in or take them off, and it will follow.',
    micIsOff1: 'The microphone is off', saySome: 'Say something', barMoves: 'The bar has to move with your voice.', micGood: 'The microphone works', micGoodText: 'Your voice gets into the call.', micSilent: 'Silence', micSilentText: 'This microphone does not hear you. Try another one.', micSilentOne: 'Check that the microphone is not switched off on the headphones or in the settings of the device.', nextMic: 'Try another one', whichMic: 'Which microphone', askThem: 'Ask if they can hear me', asked: 'Asked, waiting for an answer', whichCam: 'Which camera',
    firstAsk: 'Do you hear the other person?', asksYou: (n: string) => `${n} is asking: do you hear me?`, hearsYou: (n: string) => `${n} hears you`, hearsNot: (n: string) => `${n} does not hear you yet and is checking the sound`, yourMic: (n: string) => `${n} does not hear you. Check your microphone`, micDead: 'Your microphone is silent. Say something', check: 'Check',
    flip: 'Switch camera', leave: 'Leave', leaveOnly: 'Leave the call', endAll: 'End for everyone', full: 'Full screen',
    sharing: (n: string) => `${n} is sharing the screen`, youShare: 'You are sharing your screen', chatEmpty: 'Messages are seen by everyone in the call and are not kept after it.', message: 'Message', send: 'Send', lock: 'Close the room to new people', remove: 'Remove from the call', removeQ: (n: string) => `Remove ${n}?`, removeText: 'They will not be able to come back by the link. The room will also close to new people; you can open it again in the list of people.',
    reconnecting: 'Connection lost, reconnecting', weak: 'Weak connection', tapSound: 'Turn the sound on', left: 'You have left the call', leftText: 'Left by accident? You can come right back.', lasted: 'Duration', ended: 'The call is over', endedText: 'You can close this page.', rejoin: 'Join again', lost: 'The connection was lost', failed: 'Could not connect', failedText: 'Your network may be blocking video calls. Try another network, for example the mobile one.',
    joined: (n: string) => `${n} joined`, gone: (n: string) => `${n} left`, soon: 'The room is not open yet', soonText: (t: string) => `You can join from ${t}. This page will open by itself.`, instant: 'Video call', unsupported: 'This browser does not support video calls. Open the link in a fresh Chrome, Safari, Firefox or Edge.',
  },
  privacy: {
    title: 'Personal data', what: 'What we keep', whatText: 'What you enter in the booking form: name, email, phone, preferred way to reach you and the topic; your language and time zone; the time you joined and left the call.',
    why: 'Why', whyText: 'To arrange and hold the call: to agree on the time, send confirmations and reminders, and get in touch about it. Nothing is used for mailings or passed to third parties.',
    video: 'Video and sound', videoText: 'Calls are encrypted on the way and are not recorded. Chat messages disappear with the call.', cookies: 'Cookies', cookiesText: 'Only the ones that remember your language and theme. No analytics, no ads.',
    del: 'Deletion', delText: 'Write to us and we will delete your data:',
  },
  notFound: { title: 'Page not found', text: 'Check the link: it may have been cut in the message.', home: 'To the booking page' },
}
export type PublicDict = typeof en
export default en
