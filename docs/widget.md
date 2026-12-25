# Widget

[Русская версия](ru/widget.md) · [Back to README](../README.md)

The booking on your own website. The **Widget** page of the admin has ready code with a preview: choose the kind, the theme and the language, copy and paste.

## Kinds

```html
<!-- in the page -->
<div data-yason-call="inline"></div>

<!-- in a window, opened by a button or a link -->
<a href="https://call.example.com" data-yason-call="popup">Book a call</a>

<!-- once on the page, whatever the number of buttons -->
<script src="https://call.example.com/embed.js" async></script>
```

If the script does not load, the link still opens the booking page.

Where scripts are not allowed, use a plain frame. Its height is set by hand:

```html
<iframe src="https://call.example.com/embed" style="width:100%;height:820px;border:0;color-scheme:light"></iframe>
```

## Options

| Attribute | Meaning |
| --- | --- |
| `data-theme` | `light` or `dark`; without it, as on the visitor's device |
| `data-lang` | `en` or `ru`; without it, the visitor's language |
| `data-duration` | length of the call in minutes, chosen in advance |
| `data-name`, `data-email`, `data-comment` | fill in the form |

In a plain frame the same words go into the address: `/embed?theme=dark&lang=en&duration=30`.

## From your own code

```js
// open the window
yasonCall.open({ theme: 'dark', lang: 'en' })

// somebody has booked: a goal for your analytics
document.addEventListener('yason-call:booked', () => { /* … */ })
```

## Where it may be shown

By default on any site. To allow only your own, list them on the Widget page, one a line: `https://example.com`. A subdomain is a separate site: `https://www.example.com`.

If your site has a Content Security Policy, allow the address of the service in `script-src` and `frame-src`.
