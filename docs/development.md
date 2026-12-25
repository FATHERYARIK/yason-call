# Development

[Русская версия](ru/development.md) · [Back to README](../README.md)

## Running from source

Node.js 22.13 or newer.

```sh
npm ci
npm run dev        # http://localhost:3000
```

Open `/setup`; the setup code is in the terminal. The data goes into `./data`: delete the folder to start anew.

For calls run LiveKit next to it:

```sh
node scripts/init.mjs http://localhost:3000 --plain
livekit-server --config livekit.yaml
```

Add a line `LIVEKIT_PUBLIC_URL=ws://127.0.0.1:7880` to `.env` and restart `npm run dev`.

Before a pull request:

```sh
npm run typecheck
npm test
npm run build
```

## How the code is laid out

| Folder | What is in it |
| --- | --- |
| `app/` | Pages and API routes. Thin: they check the request and call `lib/` |
| `lib/` | Everything the server does. Start with `calls.ts` (bookings), `slots.ts` (free times), `visits.ts` (rooms), `worker.ts` (reminders and what happens by itself), `settings.ts`. Phone formats of countries are in `phone.ts` |
| `components/` | The interface: `booking/`, `room/`, `admin/`, common parts in `ui/` |
| `styles/` | Plain CSS. Colours and sizes are variables in `base.css` |
| `locales/` | Every word people see |
| `public/embed.js` | The widget's script, plain JavaScript without a build |
| `scripts/`, `deploy/` | Keys for a new install, a new password; examples for the server |
| `tests/` | Tests on Node.js's own runner, with a database in memory |

`proxy.ts` runs before every page: it picks the language and the theme and sets the security headers.

## Rules worth knowing

- **Settings** go through `cleanSection` in `lib/settings.ts`: whatever comes in leaves whole and within bounds. A new setting gets a default there and works for installs that do not have it yet.
- **The database** changes only through new steps at the end of `MIGRATIONS` in `lib/db.ts`. A step that has been released is never edited.
- **One process.** The SQLite driver is synchronous, so two people cannot take one time. Do not put `await` inside `tx()`.
- **Addresses are keys.** Links to rooms and bookings are not written to logs and are not passed to other sites.
- **Scripts and styles** run only with the nonce of the request. Nothing is loaded from other servers.
- **Touch screens.** Fields have a font of at least 16px, otherwise an iPhone zooms the page. Things to tap are at least 44px. `:hover` stands inside `@media (hover: hover)`.

## Adding a language

For example German, `de`:

1. Add the code in `locales/langs.ts`: `['en', 'ru', 'de']`.
2. Copy the folder `locales/en` to `locales/de` and translate the four files: `public.ts` (guests' pages), `admin.ts`, `mail.ts` (letters), `time.ts` (dates and cities). Leave `locale` in `time.ts` as a code for dates, such as `de-DE`. For Russian, `locales/ru` shows how word forms after numbers are made.
3. Add the language to `locales/public.ts`, `admin.ts`, `mail.ts` and `time.ts`: one import and one word in each.
4. Add a line to `WORDS` in `public/embed.js`.
5. Run `npm run typecheck` and `npm test`: they name what is missing.

Then turn the language on in the admin: Settings, Look. The switch on the page becomes a list when there are more than three languages.
