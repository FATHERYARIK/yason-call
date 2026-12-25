# Mail

[Русская версия](ru/mail.md) · [Back to README](../README.md)

Without mail the service works, but guests get no letters: they see the link only on the screen after booking. Any SMTP server will do: your mailbox or a mail service.

## Connecting

**Settings, Mail** in the admin. Save, then press **Send a test letter**.

| Provider | Server | Port | TLS from the start |
| --- | --- | --- | --- |
| Gmail, Google Workspace | `smtp.gmail.com` | 465 | on |
| Yandex | `smtp.yandex.com` | 465 | on |
| Mail.ru | `smtp.mail.ru` | 465 | on |
| Another one | see its help pages | 465, or 587 | on for 465, off for 587 |

The login is the full address. These providers do not take the usual password from other programs: make an app password in the settings of the mailbox. The address in **Send from** must belong to this mailbox.

The password is kept encrypted with a key from the data folder. It is not shown again, not even to you.

The same through `.env`, with special characters written as codes (`@` is `%40`):

```sh
SMTP_URL=smtps://user%40example.com:password@smtp.example.com:465
MAIL_FROM=user@example.com
```

`smtps://` is TLS from the start, `smtp://` is for port 587. What is filled in in the admin comes first.

## Which letters go out

**To the guest:** request received, confirmation, new time, offer of another time, a reminder to answer it, cancellation, reminders a day and an hour before. Confirmations carry a calendar invitation, and the event moves together with the call.

**To you:** new booking or request, the guest accepted, moved or cancelled, nobody agreed in time, the guest is waiting in the room, a reminder before the call.

Reminders and the address for your letters are on the same page of the settings.

## A letter has not arrived

1. Open the card of the call: **Letters** shows the state of each one and the answer of the mail server.
2. A letter that did not go is tried again, up to eight times over half a day. You can send it again by hand.
3. The state is "sent", but there is no letter: look in the spam folder. If you send from your own domain, it needs SPF and DKIM records, your mail provider's help tells which.
4. The test letter waits and fails: many hosting providers close mail ports on new servers. Try port 587, or ask the provider to open them.
