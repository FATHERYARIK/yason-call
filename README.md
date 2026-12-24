# Yason Call

[Русская версия](README.ru.md)

A booking page and video calls on your own server. People pick a free time, you get a letter, and at the agreed hour both sides open a link and talk in the browser. No accounts for guests, nothing to install, no third-party service in the middle.

![Booking page](docs/booking-light.png)

## What it does

**Booking**
- One question on the screen: the day, the time, the topic, who you are, how to reach you
- Your weekly hours with several windows a day, days off and dates with their own hours
- Length of the call, breaks around it, minimum notice, how far ahead booking is open, calls per day
- Guests see the times in their own time zone; clock changes are handled
- Name, email, phone, way of contact and topic; phone, way of contact and topic can be required, optional or off
- Topics to pick from, your own list
- Bookings are confirmed at once, or you confirm each one

**Changing plans**
- You offer another time, the guest accepts it or picks their own
- The guest moves or cancels the call by the link in the letter
- The call goes to Google, Apple or Outlook calendar in one tap, its link can be copied or shared
- Letters with a calendar invitation for every step, reminders a day and an hour before

**Calls**
- Video, sound, screen sharing and chat in the browser, on a computer and on a phone
- An easy way in: a name and one button; the camera can be turned on and looked at before entering
- The host can close the room, remove a person, end the call for everyone
- An instant room by a link, without a booking
- History: who came, when, how long you talked, your notes

**Yours**
- Logo for the light and the dark theme, photo, accent color, texts, all set in the admin
- Light and dark theme, English and Russian
- A widget for any website: in the page, in a window, or as a plain iframe
- One sign-in with the admin of your own site, if you want it

| Dark theme | Call | Admin |
| --- | --- | --- |
| ![Dark theme](docs/booking-dark.png) | ![Call](docs/call.png) | ![Admin](docs/admin.png) |

## Install with Docker

You need a Linux server with a public IP address, Docker, and a domain pointed at the server.

1. Get the code and make the settings. The command writes `.env` and `livekit.yaml` with new random keys and prints a setup code.

   ```sh
   git clone https://github.com/FATHERYARIK/yason-call.git
   cd yason-call
   docker run --rm -v "$PWD":/app -w /app -u "$(id -u):$(id -g)" node:22-slim node scripts/init.mjs https://call.example.com
   ```

2. Open the ports: `80/tcp`, `443/tcp`, `7881/tcp` and `7882/udp`.

3. Start it. The certificate is issued by itself.

   ```sh
   docker compose up -d --build
   ```

4. Open `https://call.example.com/setup`, enter the setup code and create your account. The admin shows what is left: name and logo, schedule, mail.

## Install without Docker

You need Node.js 22.13 or newer, nginx (or another web server with HTTPS) and the [LiveKit server](https://github.com/livekit/livekit/releases) binary.

```sh
git clone https://github.com/FATHERYARIK/yason-call.git /opt/yason-call
cd /opt/yason-call
npm ci
npm run build
node scripts/init.mjs https://call.example.com --plain
npm start
```

Ready examples are in [deploy](deploy): [nginx](deploy/nginx.conf), systemd units for [the service](deploy/yason-call.service) and for [LiveKit](deploy/livekit.service). Both units limit memory, and LiveKit is also limited in processor time, so calls cannot take over a server that runs other sites.

If you write the web server config yourself:
- pass `/rtc` with WebSocket support to LiveKit on port 7880 and everything else to the service on port 3000;
- always set `X-Real-IP` to the visitor's address: limits on attempts are counted by it;
- do not open ports 3000 and 7880 to the outside.

Two setups where every visitor would look like one and share the limits, sign-in included:
- **Behind Cloudflare or another CDN** tell the web server to take the real address from it: `set_real_ip_from` and `real_ip_header CF-Connecting-IP` in nginx, `trusted_proxies` in Caddy. Calls need the server's own address: pass it as `--ip`.
- **IPv6 with Docker:** without IPv6 turned on in Docker, visitors with IPv6 come from Docker's own address. Turn it on there or do not give the domain an AAAA record.

## Widget

The admin has a page with ready code. In short:

```html
<!-- in the page -->
<div data-yason-call="inline"></div>

<!-- in a window -->
<a href="https://call.example.com" data-yason-call="popup">Book a call</a>

<script src="https://call.example.com/embed.js" async></script>
```

| Attribute | Meaning |
| --- | --- |
| `data-theme` | `light` or `dark`; without it, as on the visitor's device |
| `data-lang` | `en` or `ru`; without it, the visitor's language |
| `data-duration` | length of the call in minutes, chosen in advance |
| `data-name`, `data-email`, `data-comment` | fill in the form |

The height follows the content. After a booking the element gets a `yason-call:booked` event:

```js
document.addEventListener('yason-call:booked', () => { /* your analytics */ })
```

To open the window from your own code: `yasonCall.open({ theme: 'dark', lang: 'en' })`.

Where scripts are not allowed, use a plain frame: `<iframe src="https://call.example.com/embed" style="width:100%;height:820px;border:0;color-scheme:light"></iframe>`. In the admin you can list the sites that may show the widget.

## Mail

Any SMTP server: your mailbox at a mail provider or a mail service. Set it up in the admin under Settings, Mail, or with `SMTP_URL` and `MAIL_FROM` in `.env`. There is a button for a test letter. A letter that did not go is tried again; the state of each one is seen in the card of the call.

## One sign-in for two sites

You already sign in to the admin of your own site? That site can let you in here as well: no second password, and signing out of one signs you out of both. It takes three settings here and one route there.

```sh
SSO_URL=https://example.com/admin/calls-sign-in   # the route on your site
SSO_SECRET=                                       # openssl rand -hex 32, the same on both sides
SSO_NAME=Example                                  # the button says "Sign in with Example"
```

The route on your site, `GET SSO_URL`:

- **`?state=…&to=…`** If the visitor is not your signed-in admin, show your own sign-in page first. Then redirect (303, `Cache-Control: no-store`) to `https://call.example.com/api/sso?ticket=<ticket>&to=<to>`, with `to` URL-encoded. Always to this address written in your code or settings, never to one from the request. `state` is 64 characters, 0-9 and a-f: refuse anything else.
- **`?out=<ticket>`** The owner has pressed "Sign out" here. Check the ticket: the HS256 signature and no other algorithm, `aud`, `exp`, and that `act` is `leave`. End your own session, or all of them if `all` is true, send the same `out` ticket as below, and redirect to `https://call.example.com/login`.

When your admin signs out on your site, first end your own session, then let your server tell the service: `POST https://call.example.com/api/sso`, `Content-Type: application/json`, `{"ticket": "<ticket>"}`. Sessions begun here with the password end as well.

If your sign-in page has a Content Security Policy with `form-action`, add `https://call.example.com` to it.

A ticket is a JWT signed with `SSO_SECRET` (HS256), so any JWT library makes one:

| Field | Value |
| --- | --- |
| `act` | `in` to let the owner in, `out` to end sessions here |
| `aud` | `https://call.example.com`, exactly as in `APP_URL` |
| `iat`, `exp` | Now and a minute from now, in seconds. A ticket made for more than five minutes is refused |
| `jti` | 16 or more random characters, new every time: a ticket works once |
| `state` | For `in`: as it came in the request. Ties the ticket to the browser that asked |
| `sid` | For `in` and `out`: an id of the session on your site, 16 to 100 letters and digits. Not the session's cookie |
| `until` | For `in`: when that session runs out, in seconds. The one here ends no later |
| `all` | For `out`: `true` instead of `sid` ends every session |

Whoever holds the secret can sign in here as the owner, so keep it as you keep passwords. The password of the service itself keeps working: on the day your site is down, open `https://call.example.com/login`.

## Good to know

- **Load.** The video server passes streams on and does not re-encode them, so a call between two people takes little processor time. Traffic is what counts: plan for about 2 to 4 Mbit/s each way per person with video.
- **Networks.** Sound and picture go through UDP 7882, or TCP 7881 where UDP is closed. An office network that lets out only port 443 will not connect.
- **Privacy.** Traffic is encrypted on its way to your server (DTLS-SRTP). Calls are not recorded and chat is not kept. It is not end-to-end encryption: the server's owner is trusted.
- **One host.** The service is made for one person or one shared calendar. There are no teams with separate schedules and no payments.
- **One process.** The database is SQLite in the data folder. Do not run two copies on the same data.

## Backup and update

All data is in one folder: `./data`, or the `data` volume with Docker. It holds the database, the pictures and `secret.key`, which signs the links in letters already sent. Keep the copy private. The service also keeps a copy of the database for each of the last seven days in `backups` inside the same folder, so a deleted call is gone from everywhere after a week.

```sh
# a copy of the data from Docker
docker compose stop app
docker run --rm -v yason-call_data:/data -v "$PWD":/out busybox tar czf /out/yason-call-data.tar.gz -C /data .
docker compose start app

# update
git pull
docker compose up -d --build
```

Without Docker: `git pull && npm ci && npm run build`, then restart the service.

## Development

```sh
npm ci
npm run dev        # http://localhost:3000
npm test
npm run typecheck
```

For calls, run LiveKit next to it: `node scripts/init.mjs http://localhost:3000 --plain`, set `LIVEKIT_PUBLIC_URL=ws://127.0.0.1:7880` in `.env`, then `livekit-server --config livekit.yaml`.

Made with Next.js, SQLite from Node.js itself, and [LiveKit](https://github.com/livekit/livekit). Words are in `locales`: to add a language, copy a folder there, translate it, and add it to `locales/*.ts` and to `LANGS` in `lib/types.ts`.

Found a vulnerability? Please read [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
