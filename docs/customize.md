# Make it yours

[Русская версия](ru/customize.md) · [Back to README](../README.md)

Everything here is set up in the admin, without touching the code. Changes are seen at once, on the page and in the widget.

![Settings, Look](images/settings.png)

## Look

**Settings, Look**

| What | Where it is seen | Which file |
| --- | --- | --- |
| Name | Header, letters, page title | |
| Logo | Header, letters | SVG is best. Otherwise PNG or WebP with a transparent background |
| Logo for the dark theme | The same, on dark | Needed only if the first one is lost on a dark background |
| Your photo | Next to your name on the booking page | Any, it is cropped to a circle |
| Icon of the tab | Browser tab, home screen of a phone | A square. Without it, a camera in your accent colour |
| Picture for links | Messengers and social networks, when a link is sent | 1200 by 630. Without it, one is made from your logo |

Files are SVG, PNG, WebP or JPEG up to 6 MB. They are made smaller by the service itself.

Then the accent colour, the theme by default, the languages of the pages (the first one is the main one), the clock (15:30 or 3:30 pm) and the first day of the week. The text on buttons turns black or white by itself, so it is readable on any accent colour.

The admin has a language of its own: the switch in its menu does not change the pages for guests, and `ADMIN_LANG` sets the one it opens in.

## Texts

**Settings, Texts**, separately for each language: your name and who you are, the heading, a few words for guests, topics to pick from (up to eight), and your own text about personal data.

## Form

**Settings, Form**

- Phone, way of contact and topic: required, optional or off. Name and email are always asked. The guest sees only the field the chosen way needs: a number for WhatsApp, MAX and phone, nothing more for email.
- Which ways of contact to offer. Besides the ready ones (Telegram, WhatsApp, MAX, phone, email) add up to six of your own: Signal, WeChat, Discord. For a way of your own the guest is asked for a name or a number there.
- Consent to personal data processing: a tick box the guest has to set. It leads to your own policy if you give a link, otherwise to the page of the service, with your text or the built-in one. Check which rules apply to you: the built-in text describes what the service does and is not legal advice.
- How many people fit in one room, from 2 to 20.

## Schedule

The **Schedule** page of the admin

- Your time zone. All your hours are in it, guests see their own time.
- Weekly hours, with several windows a day.
- Special dates: holidays and days with other hours.
- Rules: length of a call (up to four, the guest chooses), how often start times go, free time around a call, minimum notice, how far ahead booking is open, calls a day at most.
- New bookings are confirmed at once, or you confirm each one.
- One switch closes the booking while you are away. Calls already planned stay.

The page counts how many free times guests see now. If it says none, look at the rules.

## How calls end

You can end a call with a button. If nobody does, the service closes it itself:

- 5 minutes after everybody has left, if there was a talk;
- an instant room nobody has come to: in an hour;
- a booking nobody has come to: half an hour after its end;
- a person left alone for more than 30 minutes, most likely a forgotten tab, is let go.

The host can open a finished call again by the same link while its time is not up.

## What needs the code

Another language: a folder with four files of words, see [Development](development.md#adding-a-language). Fonts and the layout: `styles/`, where colours and sizes are variables at the top of `base.css`. The service is under the MIT license: change what you like and keep the license file.
