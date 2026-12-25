/**
 * Puts the booking on any page.
 *   <div data-yason-call="inline"></div>                       the booking in the page
 *   <a href="https://…" data-yason-call="popup">Book</a>       a window over the page
 * Options: data-theme="light|dark", data-lang="en|ru", data-duration="30".
 * From your own code: yasonCall.open({ theme: "dark", lang: "ru" }) opens the window.
 * When somebody has booked, the element gets a "yason-call:booked" event (it bubbles): use it for your analytics.
 */
(function () {
  'use strict'
  // the page this stands on speaks its own language, so the few words outside the frame are here
  var WORDS = {
    en: { close: 'Close', loading: 'Loading', open: 'Open the booking in a new tab' },
    ru: { close: 'Закрыть', loading: 'Загружаем', open: 'Открыть запись в новой вкладке' },
  }
  var script = document.currentScript
  var origin = new URL(script ? script.src : location.href).origin
  if (window.__yasonCall) return
  window.__yasonCall = true
  var frames = []

  function frame(el) {
    var q = new URLSearchParams()
    ;['theme', 'lang', 'duration', 'name', 'email', 'comment'].forEach(function (k) { if (el.dataset[k]) q.set(k, el.dataset[k]) })
    var f = document.createElement('iframe')
    q.set('fit', '1')
    f.src = origin + '/embed?' + q
    f.allow = 'clipboard-write; web-share' // "copy the link" after the booking
    f.title = el.dataset.title || el.textContent.trim() || 'Booking'
    f.style.cssText = 'display:block;width:100%;height:640px;border:0;background:transparent;color-scheme:light;scroll-margin-top:88px'
    f.setAttribute('allowtransparency', 'true')
    frames.push({ f: f, el: el })
    return f
  }
  window.addEventListener('message', function (e) {
    if (e.origin !== origin || !e.data) return
    frames.forEach(function (x) {
      if (e.source !== x.f.contentWindow) return
      if (e.data.type === 'yason-call:height') { x.f.style.height = Math.max(200, Math.min(6000, Number(e.data.height) || 0)) + 'px'; if (x.ready) { x.ready(); x.ready = null } }
      if (e.data.type === 'yason-call:escape' && x.close) x.close()
      // the next question starts at the top: into view, if the visitor has scrolled past it
      if (e.data.type === 'yason-call:step') { if (x.top) x.top(); else if (x.f.getBoundingClientRect().top < 0) x.f.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }) }
      if (e.data.type === 'yason-call:booked') (x.el.isConnected ? x.el : document).dispatchEvent(new CustomEvent('yason-call:booked', { bubbles: true }))
    })
  })

  // through the browser's own animations: a site with a strict style policy cannot switch them off by accident
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  function play(el, frames, ms, more) { try { return el.animate(frames, Object.assign({ duration: calm ? 1 : ms, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }, more)) } catch (e) { return null } }

  function popup(el) {
    var d = document.createElement('dialog'), box = document.createElement('div'), x = document.createElement('button'), root = document.documentElement, was = root.style.overflow, gap = root.style.paddingRight, wait = document.createElement('div'), leaving = false
    var words = WORDS[(el.dataset.lang || root.lang || '').slice(0, 2).toLowerCase()] || WORDS.en, theme = el.dataset.theme, plate = theme === 'dark' ? '#1a1b21' : theme === 'light' ? '#fff' : ''
    var phone = window.innerWidth <= 640
    d.style.cssText = 'box-sizing:border-box;width:min(744px,100vw);max-width:none;max-height:100dvh;margin:' + (phone ? '0' : 'max(0px,calc((100dvh - 800px)/2))') + ' auto auto;padding:56px 12px 24px;border:0;background:transparent;overflow:auto;overscroll-behavior:contain;outline:none'
    // the top edge stays where it is while the questions change their height; the plate is there at once, the booking comes up on it
    box.style.cssText = 'position:relative;min-height:' + (phone ? 520 : 600) + 'px;border-radius:20px;background:' + (plate || 'transparent')
    x.type = 'button'
    x.setAttribute('aria-label', el.dataset.close || words.close)
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
    x.style.cssText = 'position:fixed;top:max(6px,env(safe-area-inset-top));right:12px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:#fff;color:#1b1d24;cursor:pointer'
    // until the page inside answers there is a ring; if it does not answer, a plain link
    wait.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;pointer-events:none'
    var ring = document.createElement('span'), dark = theme === 'light' ? '27,29,36' : '255,255,255'
    ring.className = 'yason-call-ring'; ring.setAttribute('role', 'status'); ring.setAttribute('aria-label', words.loading)
    ring.style.cssText = 'width:34px;height:34px;box-sizing:border-box;border:3px solid rgba(' + dark + ',.16);border-top-color:rgba(' + dark + ',.8);border-radius:50%'
    wait.appendChild(ring)
    var slow = setTimeout(function () {
      var a = document.createElement('a')
      a.href = origin; a.target = '_blank'; a.rel = 'noopener'; a.textContent = words.open
      a.style.cssText = 'padding:12px 20px;border-radius:99px;background:#fff;color:#1b1d24;font:600 16px/1.4 system-ui,sans-serif;text-decoration:none;pointer-events:auto'
      wait.replaceChildren(a)
    }, 12000)
    box.appendChild(frame(el)); box.appendChild(wait); d.appendChild(x); d.appendChild(box); document.body.appendChild(d)
    var mine = frames[frames.length - 1]
    mine.f.style.opacity = '0'; mine.f.style.pointerEvents = 'none'
    mine.ready = function () {
      clearTimeout(slow); mine.f.style.pointerEvents = ''; mine.f.style.opacity = '1'
      play(wait, [{ opacity: 1 }, { opacity: 0 }], 160)
      var a = play(mine.f, [{ opacity: 0 }, { opacity: 1 }], 260), end = function () { wait.remove(); box.style.background = 'transparent'; box.style.minHeight = '0' }
      if (a) a.onfinish = end; else end()
    }
    mine.top = function () { d.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }) }
    function close() {
      if (leaving) return
      leaving = true
      play(d, [{ opacity: 1 }, { opacity: 0 }], 180, { pseudoElement: '::backdrop', easing: 'ease-in' })
      play(x, [{ opacity: 1 }, { opacity: 0 }], 120)
      var a = play(box, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(12px) scale(.985)' }], 180, { easing: 'ease-in' })
      if (a) { a.onfinish = function () { d.close() }; setTimeout(function () { if (d.open) d.close() }, 400) } else d.close()
    }
    mine.close = close // Escape pressed inside the frame
    x.onclick = close
    d.onclick = function (e) { if (e.target === d) close() }
    d.addEventListener('cancel', function (e) { e.preventDefault(); close() })
    d.addEventListener('close', function () { clearTimeout(slow); root.style.overflow = was; root.style.paddingRight = gap; frames = frames.filter(function (y) { return !d.contains(y.f) }); d.remove(); el.focus && el.focus({ preventScroll: true }) })
    // without its scroll bar the page would move sideways
    var bar = window.innerWidth - root.clientWidth
    if (bar > 0) root.style.paddingRight = bar + 'px'
    root.style.overflow = 'hidden'
    var s = document.createElement('style'); s.textContent = 'dialog::backdrop{background:rgba(10,11,15,.72)}'; d.appendChild(s)
    d.showModal()
    play(d, [{ opacity: 0 }, { opacity: 1 }], 220, { pseudoElement: '::backdrop' })
    play(box, [{ opacity: 0, transform: 'translateY(18px) scale(.985)' }, { opacity: 1, transform: 'none' }], 340)
    play(x, [{ opacity: 0 }, { opacity: 1 }], 220, { delay: calm ? 0 : 120 })
    play(ring, [{ transform: 'none' }, { transform: 'rotate(1turn)' }], 800, { iterations: Infinity, easing: 'linear', duration: calm ? 3000 : 800 })
  }

  function start() {
    document.querySelectorAll('[data-yason-call="inline"]:not([data-ready])').forEach(function (el) { el.setAttribute('data-ready', ''); el.appendChild(frame(el)) })
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-yason-call="popup"]')
    // a click that opens a new tab stays a plain link
    if (!el || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || !window.HTMLDialogElement) return
    e.preventDefault()
    popup(el)
  })
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start()
  window.yasonCall = {
    refresh: start, origin: origin,
    open: function (options) { var el = document.createElement('a'); Object.keys(options || {}).forEach(function (k) { if (options[k]) el.dataset[k] = options[k] }); popup(el) },
  }
})()
