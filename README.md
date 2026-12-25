<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.png">
  <img src="docs/images/banner.png" alt="Yason Call: booking page and video calls on your own server" width="100%">
</picture>

# Yason Call

[![CI](https://github.com/FATHERYARIK/yason-call/actions/workflows/ci.yml/badge.svg)](https://github.com/FATHERYARIK/yason-call/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/FATHERYARIK/yason-call?color=4268ba)](https://github.com/FATHERYARIK/yason-call/releases)
[![License](https://img.shields.io/badge/License-MIT-4268ba)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-4268ba)](https://nodejs.org)
[![Docker](https://img.shields.io/badge/Docker-compose-4268ba)](docs/install.md)

**[Quick start](#quick-start) · [Documentation](#documentation) · [Changes](CHANGELOG.md) · [Русская версия](README.ru.md)**

A booking page and video calls on your own server. People pick a free time, you get a letter, and at the agreed hour both sides open a link and talk in the browser. No accounts for guests, nothing to install, no third-party service in the middle.

<img src="docs/images/booking.webp" alt="A guest books a call: the day, the time, the topic, contacts, done" width="800">

## What it does

**Booking**
- Four short steps: the day, the time, the topic, who you are and how to reach you
- Your weekly hours with several windows a day, days off and dates with their own hours
- Length of the call, breaks around it, minimum notice, how far ahead booking is open, calls per day
- Guests see the times in their own time zone; clock changes are handled
- Phone, way of contact and topic can be required, optional or off; add your own ways of contact and topics
- Bookings are confirmed at once, or you confirm each one

**Changing plans**
- You offer another time, the guest accepts it or picks their own
- The guest moves or cancels the call by the link in the letter
- The call goes to Google, Apple or Outlook calendar in one tap
- Letters with a calendar invitation for every step, reminders a day and an hour before

**Calls**
- Video, sound, screen sharing and chat in the browser, on a computer and on a phone
- Pictures can be moved: the small video goes anywhere, people trade places, next to a shared screen they stand on the side you like
- Picture in picture: the call stays over other windows, with the buttons, while you work in another program
- A bell when somebody joins, heard from another tab too
- Help with the sound that anybody can follow: a test bell, a bar for the microphone, a loudspeaker button on Android, and a way to ask the other side "do you hear me?"
- An easy way in: a name and one button; it is seen how many people are already there, and the camera can be checked before entering
- The host can close the room, remove a person, end the call for everyone
- An instant room by a link, without a booking
- Calls end by themselves once everybody has left
- History: who came, when, how long you talked, your notes

**Yours**
- Logo for the light and the dark theme, photo, tab icon, picture for links, accent colour, every text on the page
- Light and dark theme, English and Russian, 24-hour or 12-hour clock, weeks from Monday or Sunday
- A widget for any website: in the page, in a window, or as a plain iframe
- One sign-in with the admin of your own site, if you want it

<table>
<tr><td width="50%"><img src="docs/images/booking-dark.png" alt="Dark theme"><br><sub>Dark theme</sub></td><td width="50%"><img src="docs/images/call.png" alt="Call"><br><sub>Call</sub></td></tr>
<tr><td width="50%"><img src="docs/images/admin.png" alt="Admin"><br><sub>Admin</sub></td><td width="50%"><img src="docs/images/settings.png" alt="Your own look"><br><sub>Your own look</sub></td></tr>
</table>

## Quick start

You need a Linux server with a public IP address, Docker, and a domain pointed at the server. Ports `80/tcp`, `443/tcp`, `7881/tcp` and `7882/udp` must be open.

```sh
git clone https://github.com/FATHERYARIK/yason-call.git
cd yason-call

# writes .env and livekit.yaml with new random keys, prints a setup code
docker run --rm -v "${PWD}:/app" -w /app -u "$(id -u):$(id -g)" node:22-slim node scripts/init.mjs https://call.example.com

docker compose up -d --build
```

Open `https://call.example.com/setup`, enter the setup code and create your account. The admin shows what is left: name and logo, schedule, mail.

Want to look at it on your own computer first, already have nginx on the server, or do not use Docker? See [Installation](docs/install.md).

## Documentation

| Page | What is in it |
| --- | --- |
| [Installation](docs/install.md) | With Docker, next to an existing web server, without Docker, on your own computer |
| [Make it yours](docs/customize.md) | Logo, colours, texts, form, schedule, languages, personal data |
| [Widget](docs/widget.md) | The booking on your own website |
| [Mail](docs/mail.md) | Connecting a mailbox, which letters go out, why they may not arrive |
| [One sign-in for two sites](docs/sso.md) | Entering this admin from the admin of your own site |
| [Upkeep](docs/upkeep.md) | Backup, update, moving to another server, a forgotten password |
| [When something does not work](docs/troubleshooting.md) | Certificate, video, letters, widget |
| [Development](docs/development.md) | Running from source, how the code is laid out, adding a language |

## Good to know

- **Load.** The video server passes streams on and does not re-encode them, so a call between two people takes little processor time. Traffic is what counts: plan for about 2 to 4 Mbit/s each way per person with video.
- **Networks.** Sound and picture go through UDP 7882, or TCP 7881 where UDP is closed. An office network that lets out only port 443 will not connect.
- **Privacy.** Traffic is encrypted on its way to your server (DTLS-SRTP). Calls are not recorded and chat is not kept. It is not end-to-end encryption: the server's owner is trusted.
- **One host.** The service is made for one person or one shared calendar. There are no teams with separate schedules and no payments.
- **One process.** The database is SQLite in the data folder. Do not run two copies on the same data.

## Taking part

Ideas, bug reports and translations are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Found a vulnerability? Please read [SECURITY.md](SECURITY.md). What has changed between versions is in [CHANGELOG.md](CHANGELOG.md).

Made with Next.js, SQLite from Node.js itself, and [LiveKit](https://github.com/livekit/livekit).

## License

[MIT](LICENSE)
