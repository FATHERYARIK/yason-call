# One sign-in for two sites

[Русская версия](ru/sso.md) · [Back to README](../README.md)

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
