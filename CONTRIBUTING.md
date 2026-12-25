# Taking part

Thank you for wanting to help. You can write in English or in Russian.

**A bug.** Look through the [known answers](docs/troubleshooting.md), then open an issue. Remove links to rooms and bookings, addresses and keys from logs and pictures.

**A vulnerability.** Not in an issue: see [SECURITY.md](SECURITY.md).

**An idea.** Open an issue before writing a lot of code. The service is meant to stay small: one host, one server, one process, nothing to configure in files after the install. Teams, payments and recording are not planned.

**A translation.** Very welcome: [Adding a language](docs/development.md#adding-a-language).

**A pull request**
- One change at a time, with a few words about why.
- `npm run typecheck`, `npm test` and `npm run build` pass. A change in how something works comes with a test.
- Look at it on a phone, in the light and in the dark theme, and with the keyboard.
- New words go into every language in `locales/`. If you do not know one of them, say so in the pull request.
- A new dependency needs a good reason.

By sending a pull request you agree that your work is published under the [MIT license](LICENSE).
