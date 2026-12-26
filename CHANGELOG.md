# Changes

## 1.4.1, 26 December 2026

- The admin has a language of its own: switching it no longer changes the booking page and the calls
- `ADMIN_LANG` sets the language the admin opens in
- Letters for a call made in the admin are in the main language of the pages unless another one is picked

## 1.4.0, 25 December 2026

"I cannot hear you": help that anybody can follow.

- Sound and camera is a new window: big rows with short names instead of drop-down lists, no doubles of the same device; a tap plays a bell on that device
- "Do you hear the bell?" Yes or no: on a no the next device is tried, and at the end there is plain advice
- A microphone shows a bar that moves with the voice, and says so when it hears nothing
- The other side can be asked "do you hear me?"; the question comes up on their screen with two buttons
- On an Android phone there is a loudspeaker button in the row, as in any call: loud or at the ear. A call starts loud when no headphones are connected
- On Android the voices are started anew when the microphone is allowed: before, they could stay where nobody hears them
- A microphone that gives no sound at all is noticed, and the chosen devices are kept for the next call
- A drop-down list near the edge of a dialog is no longer cut off

## 1.3.0, 25 December 2026

What people asked for after their first calls.

- The small video can be put anywhere, not only in the corners; a quick throw still sends it to the edge
- With three and more people a picture dropped on another one trades places with it
- Next to a shared screen the people can be taken to any side of the window
- All of this works with a finger and from a keyboard (arrows)
- Picture in picture: Chrome and Edge on a computer keep the call over other windows, with the microphone, the camera and the way out; other browsers that can, take out the video of the other person or the shared screen
- The bell of a new person is louder, goes to the speakers chosen for the call and is no longer lost in Safari

## 1.2.0, 25 December 2026

The booking form is shorter: four steps instead of five.

- Name, email and the way of contact are on one screen
- Only the field the chosen way needs is shown: a number for WhatsApp, MAX and phone, nothing more for email
- A number typed where a Telegram name is asked is kept as a phone number

## 1.1.1, 25 December 2026

A security review by the OWASP Top 10. Nothing was found that lets a stranger in or shows somebody else's booking; what could be stronger, now is. Updating is recommended.

- nodemailer 11.2.0: a hostile mail server could freeze the service with one answer
- A flood of requests from many addresses no longer costs the server processor time
- Passwords that are guessed first (keyboard rows, common words, the login itself) are not taken; a session lasts three months at most, then the password is asked for again
- The log tells about sign-ins, changed passwords and refused attempts, with the address they came from
- The daily limits see one Gmail mailbox behind all spellings with dots
- Invisible characters are taken out of what guests type, and links written with dots of other scripts are taken apart in names
- Deleting a call closes its room, even with people inside
- Pages get `Cross-Origin-Opener-Policy`, answers of the API their own strict `Content-Security-Policy`
- In Docker the video server and Caddy run without the system rights they do not need
- Every change is checked by CodeQL, `npm audit` and package signatures; the actions in CI are fixed by commit

## 1.1.0, 25 December 2026

- Your own icon of the tab and picture for links; without them both are made from the accent colour and the logo
- Your own ways of contact in the form, for example Signal
- Your own text about personal data in each language
- 12-hour clock and weeks that start on Sunday
- The phone field puts numbers into groups while they are typed, offers the visitor's country code and says when digits are missing
- Those about to join see how many people are already in the call
- Calls end by themselves when everybody has left; an empty room can be ended from the list
- A new password by a command on the server: `scripts/password.mjs`
- Docker next to another web server: `deploy/behind-nginx.yml`
- A language is now added in one folder and a few lines
- Documentation in `docs/`, in English and Russian

## 1.0.0, 24 December 2026

The first version: booking page, schedule, letters with calendar invitations, moving and cancelling, video calls, widget, shared sign-in.
