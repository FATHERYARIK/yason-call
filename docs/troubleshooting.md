# When something does not work

[Русская версия](ru/troubleshooting.md) · [Back to README](../README.md)

First look into the logs: `docker compose logs --tail 100 app livekit caddy`, or `sudo journalctl -n 100 -u yason-call -u livekit`.

## Installation

**"address already in use" for port 80 or 443.** Another web server is running. See [With Docker, next to another web server](install.md#with-docker-next-to-another-web-server).

**The site does not open, or the certificate is wrong.** Check that the domain points at this server and that ports 80 and 443 are open, in the hosting panel too. `docker compose logs caddy` says why the certificate was not issued.

**".env is already there".** `init.mjs` does not write over keys. For new ones move `.env` and `livekit.yaml` away first.

**I do not know the setup code.** It is in `.env`, in the line `SETUP_CODE`. If the line is empty, open `/setup` and look into the log of the service.

**The setup page says the account is there already.** Sign in at `/login`. Forgotten password: see [Upkeep](upkeep.md#a-forgotten-password).

## Booking

**Guests see no free time.** The Schedule page shows how many free times there are. Usually the reason is the minimum notice, the limit of calls a day, or a switched off **Take bookings**.

**The hours are shifted.** Check your time zone on the Schedule page. Guests see their own time, and it is named under the calendar.

**"Too many attempts" for everybody.** The web server does not tell the visitors apart. It must set `X-Real-IP`; behind a CDN see [Installation](install.md#behind-cloudflare-and-ipv6).

## Calls

**The admin says the video server does not answer.** Check that LiveKit is running: `docker compose ps`, or `systemctl status livekit`. The key and the secret must be the same in `.env` and in `livekit.yaml`.

**The room opens, but there is no picture or sound, or "Could not connect".** Most often it is one of these:
- `7882/udp` and `7881/tcp` are closed. Look in the hosting panel too: some providers have a firewall of their own.
- `node_ip` in `livekit.yaml` is not the public address of the server. After a change run `docker compose restart livekit`.
- The web server does not pass `/rtc` to LiveKit with WebSocket support.
- The network of one of you lets out only port 443. Try the mobile network.

**One of you does not hear the other.** Press **Sound** in the call: a bell plays on one device after another until it is heard, and the microphone shows whether it hears the voice. From the **Microphone** tab the other side can be asked "do you hear me?". On an Android phone, browsers that came with it may lose the sound: open the link in Chrome.

**The browser does not ask for the camera.** The page must be opened by `https://`. If access was refused once, the browser remembers it: click the icon to the left of the address and allow it.

**The history does not show who came, and calls do not end by themselves.** LiveKit cannot tell the service about them. The address in `webhook` in `livekit.yaml` must be `http://app:3000/api/livekit` with Docker, `http://127.0.0.1:3000/api/livekit` without it.

## Mail

See [A letter has not arrived](mail.md#a-letter-has-not-arrived).

## Widget

**An empty place instead of the booking.** Open the browser console. A message about `frame-ancestors` means the site is not in the list on the Widget page. A message about `script-src` or `frame-src` means the policy of your own site does not allow the address of the service.

**An old picture when a link is sent.** Messengers keep pictures for some time. The new one appears later by itself.

## Still no answer

Open an issue. Write the version, how it is installed, what you did and what you saw, and add the log. Before that remove from the log the links to rooms and bookings, addresses and keys.
