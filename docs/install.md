# Installation

[Русская версия](ru/install.md) · [Back to README](../README.md)

- [What you need](#what-you-need)
- [With Docker](#with-docker)
- [With Docker, next to another web server](#with-docker-next-to-another-web-server)
- [Without Docker](#without-docker)
- [On your own computer](#on-your-own-computer)
- [Behind Cloudflare, and IPv6](#behind-cloudflare-and-ipv6)
- [Settings in .env](#settings-in-env)

## What you need

- A Linux server with a public IPv4 address. 2 GB of memory is enough, the build takes more than the work itself.
- A domain or a subdomain of its own, for example `call.example.com`, with an A record that points at the server. A path such as `example.com/call` is not supported.
- Open ports, in the server's own firewall and in the hosting panel if it has one:

| Port | What for |
| --- | --- |
| `80/tcp`, `443/tcp` | The site and its certificate |
| `7882/udp` | Sound and picture |
| `7881/tcp` | Sound and picture for networks without UDP |

HTTPS is not optional: browsers give the camera and the microphone only to safe pages.

## With Docker

1. Get the code and make the settings. The command writes `.env` and `livekit.yaml` with new random keys and prints a setup code.

   ```sh
   git clone https://github.com/FATHERYARIK/yason-call.git
   cd yason-call
   docker run --rm -v "${PWD}:/app" -w /app -u "$(id -u):$(id -g)" node:22-slim node scripts/init.mjs https://call.example.com
   ```

   It takes the server's address from the domain. If the domain does not point at the server yet, or stands behind a proxy, add the address yourself: `--ip 203.0.113.7`.

2. Start it. The certificate is issued by itself.

   ```sh
   docker compose up -d --build
   ```

3. Open `https://call.example.com/setup`, enter the setup code and create your account. The code is also in `.env`, in the line `SETUP_CODE`.

4. Go through the steps the admin shows: name and logo, schedule, mail. Then book a call with yourself and join it from a phone on the mobile network: this checks the ports.

## With Docker, next to another web server

Ports 80 and 443 are taken by nginx or another web server? Then let it pass requests to this service.

1. Do step 1 from above.
2. Add a line to `.env`. The service then listens only on the server itself, and Caddy is not started.

   ```sh
   echo "COMPOSE_FILE=docker-compose.yml:deploy/behind-nginx.yml" >> .env
   docker compose up -d --build
   ```

3. Get a certificate and turn on the site in nginx:

   ```sh
   sudo certbot certonly --nginx -d call.example.com
   sed 's/call\.example\.com/YOUR.DOMAIN/g' deploy/nginx.conf | sudo tee /etc/nginx/sites-available/yason-call.conf > /dev/null
   sudo ln -s /etc/nginx/sites-available/yason-call.conf /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

4. Open `/setup` as above.

If you write the web server config yourself:
- pass `/rtc` with WebSocket support to LiveKit on port 7880 and everything else to the service on port 3000;
- answer 404 to `/api/livekit` and `/api/tick`: they are only for the service itself;
- always set `X-Real-IP` to the visitor's address: limits on attempts are counted by it;
- do not open ports 3000 and 7880 to the outside.

## Without Docker

You need Node.js 22.13 or newer, nginx with certbot, and git. The commands are for Debian and Ubuntu.

1. The code and the settings:

   ```sh
   sudo git clone https://github.com/FATHERYARIK/yason-call.git /opt/yason-call
   cd /opt/yason-call
   sudo npm ci
   sudo npm run build
   sudo node scripts/init.mjs https://call.example.com --plain
   ```

2. A user for the service, a folder for its data, and the right to read the settings:

   ```sh
   sudo useradd --system --shell /usr/sbin/nologin yason-call
   sudo install -d -o yason-call -g yason-call -m 700 data
   sudo chown yason-call .env
   ```

3. LiveKit, the video server. On an ARM server take the `linux_arm64` file.

   ```sh
   curl -L https://github.com/livekit/livekit/releases/download/v1.14.1/livekit_1.14.1_linux_amd64.tar.gz | sudo tar xz -C /usr/local/bin livekit-server
   sudo useradd --system --shell /usr/sbin/nologin livekit
   sudo install -D -o root -g livekit -m 640 livekit.yaml /etc/livekit/livekit.yaml
   ```

4. Start both. The units limit memory, and LiveKit is also limited in processor time, so calls cannot take over a server that runs other sites.

   ```sh
   sudo cp deploy/yason-call.service deploy/livekit.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now livekit yason-call
   curl http://127.0.0.1:3000/api/health
   ```

   The answer is `{"ok":true}`. If Node.js is not at `/usr/bin/node`, correct the path in `yason-call.service`.

5. The certificate and nginx: step 3 of the [previous section](#with-docker-next-to-another-web-server). Then open `https://call.example.com/setup`.

## On your own computer

To look around before renting a server. You need Docker; the address is `https://localhost`.

```sh
git clone https://github.com/FATHERYARIK/yason-call.git
cd yason-call
docker run --rm -v "${PWD}:/app" -w /app node:22-slim node scripts/init.mjs https://localhost
docker compose up -d --build
```

Open `https://localhost/setup`. The browser warns about the certificate: it is made on the spot, so agree to go on. Calls work between two windows of this computer, not with other people. In Windows run the commands in PowerShell.

To remove it together with its data: `docker compose down -v`.

## Behind Cloudflare, and IPv6

In two setups every visitor looks like one and shares the limits on attempts, sign-in included:

- **Behind Cloudflare or another CDN** tell the web server to take the real address from it: `set_real_ip_from` and `real_ip_header CF-Connecting-IP` in nginx, `trusted_proxies` in Caddy. Calls do not go through the CDN and need the server's own address: pass it as `--ip` to `init.mjs`.
- **IPv6 with Docker.** Without IPv6 turned on in Docker, visitors with IPv6 come from Docker's own address. Turn it on there or do not give the domain an AAAA record.

## Settings in .env

`init.mjs` fills in what is needed; everything else is set up in the admin. After a change run `docker compose up -d`, or `sudo systemctl restart yason-call`.

| Name | Meaning |
| --- | --- |
| `APP_URL` | The public address, without a slash at the end |
| `DOMAIN` | The same without `https://`, for Caddy |
| `SETUP_CODE` | Asked once, when the owner's account is created. Empty: a code is made at the start and printed to the log |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | The same pair as in `livekit.yaml` |
| `LIVEKIT_URL` | How the service reaches LiveKit. Docker sets it itself |
| `LIVEKIT_PUBLIC_URL` | How a browser reaches LiveKit. Empty: the same domain |
| `HOSTNAME`, `PORT` | Where the service listens |
| `DATA_DIR` | Bookings, settings and pictures |
| `ADMIN_LANG` | The language the admin opens in, `en` or `ru`. Empty: the main language of the pages |
| `APP_SECRET` | Signs guests' links, at least 32 characters. Empty: made once and kept in the data folder |
| `SMTP_URL`, `MAIL_FROM` | Mail, if you do not want to set it up in the admin: see [Mail](mail.md) |
| `SSO_URL`, `SSO_SECRET`, `SSO_NAME` | See [One sign-in for two sites](sso.md) |
