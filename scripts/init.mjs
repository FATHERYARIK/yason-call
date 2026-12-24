// Makes .env and livekit.yaml with fresh random keys.
//   node scripts/init.mjs https://call.example.com            for docker compose
//   node scripts/init.mjs https://call.example.com --plain    for running without Docker
// The server's public IP is taken from the domain; behind a proxy such as Cloudflare give it yourself: --ip 203.0.113.7
import { randomBytes } from 'node:crypto'
import { resolve4 } from 'node:dns/promises'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..'), args = process.argv.slice(2)
const stop = (text) => { console.error(text); process.exit(1) }
const plain = args.includes('--plain'), at = args.indexOf('--ip')
let url
try { url = new URL(args.find((a) => /^https?:\/\//.test(a)) ?? '') } catch { stop('Give the address of the service, for example: node scripts/init.mjs https://call.example.com') }
const local = ['localhost', '127.0.0.1'].includes(url.hostname)
if (url.protocol !== 'https:' && !local) stop('The address must start with https://: browsers give the camera and the microphone only to safe pages.')
if (url.pathname !== '/') stop('The service lives at the root of its own domain, a path is not supported.')

const files = { env: path.join(root, '.env'), livekit: path.join(root, 'livekit.yaml') }
for (const f of Object.values(files)) if (fs.existsSync(f)) stop(`${path.basename(f)} is already there. Move it away first if you want new keys.`)

const ip = at >= 0 ? args[at + 1] : local ? '127.0.0.1' : (await resolve4(url.hostname).catch(() => []))[0]
if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip ?? '')) stop(`${url.hostname} has no A record yet. Point the domain at the server, or give the address: --ip 203.0.113.7`)

const word = (n) => randomBytes(n).toString('base64url').replace(/[-_]/g, 'x')
const key = `call${word(9)}`, secret = word(36), code = word(9)

fs.writeFileSync(files.env, `# The public address, without a slash at the end
APP_URL=${url.origin}
# The same without https://, for Caddy in docker compose
DOMAIN=${url.hostname}

# Asked once, when you create the owner's account at ${url.origin}/setup
SETUP_CODE=${code}

# The same pair is in livekit.yaml
LIVEKIT_API_KEY=${key}
LIVEKIT_API_SECRET=${secret}
${plain ? 'LIVEKIT_URL=http://127.0.0.1:7880\n\nHOSTNAME=127.0.0.1\nPORT=3000\n# Bookings, settings and pictures\nDATA_DIR=./data\n' : ''}
# Mail can also be set up later in the admin. Characters like @ in the login or password are written as %40
# SMTP_URL=smtps://user%40example.com:password@smtp.example.com:465
# MAIL_FROM=user@example.com
`, { mode: 0o600 })

fs.writeFileSync(files.livekit, `# LiveKit, the video server. All settings: https://docs.livekit.io/home/self-hosting/deployment/
port: 7880
# Reached only through the web server, which passes /rtc
bind_addresses: ["${plain ? '127.0.0.1' : '0.0.0.0'}"]
rtc:
  # Open these two in the firewall: sound and picture go through UDP, TCP is for networks without it
  udp_port: 7882
  tcp_port: 7881
  # The public address of this server
  node_ip: ${ip}
  use_external_ip: false
room:
  # Rooms are made only by the service: a pass alone opens nothing
  auto_create: false
  empty_timeout: 600
  departure_timeout: 60
keys:
  ${key}: ${secret}
webhook:
  api_key: ${key}
  urls: ["http://${plain ? '127.0.0.1' : 'app'}:3000/api/livekit"]
logging:
  level: info
`, { mode: 0o600 })

console.log(`Done: .env and livekit.yaml for ${url.origin}, server ${ip}.
Start the service, open ${url.origin}/setup and enter the setup code: ${code}`)
