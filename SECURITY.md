# Security

Please report vulnerabilities privately: open the Security tab of this repository and choose "Report a vulnerability". Do not write about them in public issues before a fix is out. Fixes go into the latest version.

What the service relies on:

- **The web server in front.** It gives HTTPS and writes the visitor's address into `X-Real-IP`. Without it the limits on attempts can be avoided.
- **The data folder.** `secret.key` signs guests' links and seals the SMTP password. Whoever has the folder has everything.
- **Links as keys.** The link in a guest's letter lets its holder move or cancel that one booking. The link to a room lets its holder enter that room; the host can close the room and remove people.
- **The shared sign-in, if it is on** ([docs/sso.md](docs/sso.md)). `SSO_SECRET` makes tickets that let their holder in as the owner. A ticket works once, for a minute, and only in the browser that asked for it. The other site's admin is then as good as this one.
- **LiveKit's keys.** They are in `.env` and in `livekit.yaml`. Port 7880 must not be open to the outside, `auto_create` must stay off.

What is checked at every change: the tests, CodeQL with its extended set of rules, known holes in packages (`npm audit`) and the signatures of packages. Dependabot tells about new holes in between.
