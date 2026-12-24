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
  var script = document.currentScript
  var origin = new URL(script ? script.src : location.href).origin
  if (window.__yasonCall) return
  window.__yasonCall = true
  var frames = []

  function frame(el) {
    var q = new URLSearchParams()
    ;['theme', 'lang', 'duration', 'name', 'email', 'comment'].forEach(function (k) { if (el.dataset[k]) q.set(k, el.dataset[k]) })
    var f = document.createElement('iframe')
    f.src = origin + '/embed' + (String(q) ? '?' + q : '')
    f.title = el.dataset.title || el.textContent.trim() || 'Booking'
    f.style.cssText = 'display:block;width:100%;height:640px;border:0;background:transparent;color-scheme:normal'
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
      if (e.data.type === 'yason-call:booked') (x.el.isConnected ? x.el : document).dispatchEvent(new CustomEvent('yason-call:booked', { bubbles: true }))
    })
  })

  function popup(el) {
    var d = document.createElement('dialog'), box = document.createElement('div'), x = document.createElement('button'), was = document.documentElement.style.overflow, wait = document.createElement('div')
    var ru = /^ru/.test(el.dataset.lang || document.documentElement.lang)
    d.style.cssText = 'box-sizing:border-box;width:min(1040px,100vw);max-width:none;max-height:100dvh;margin:auto;padding:52px 12px 24px;border:0;background:transparent;overflow:auto'
    x.type = 'button'
    x.setAttribute('aria-label', el.dataset.close || (ru ? 'Закрыть' : 'Close'))
    x.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
    x.style.cssText = 'position:fixed;top:max(6px,env(safe-area-inset-top));right:12px;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:#fff;color:#1b1d24;cursor:pointer'
    // until the page inside answers there is a ring; if it does not answer, a plain link
    wait.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;pointer-events:none'
    wait.innerHTML = '<span class="yason-call-ring" role="status" aria-label="' + (ru ? 'Загружаем' : 'Loading') + '"></span>'
    var slow = setTimeout(function () {
      var a = document.createElement('a')
      a.href = origin; a.target = '_blank'; a.rel = 'noopener'; a.textContent = ru ? 'Открыть запись в новой вкладке' : 'Open the booking in a new tab'
      a.style.cssText = 'padding:12px 20px;border-radius:99px;background:#fff;color:#1b1d24;font:600 16px/1.4 system-ui,sans-serif;text-decoration:none;pointer-events:auto'
      wait.replaceChildren(a)
    }, 12000)
    box.appendChild(frame(el)); d.appendChild(x); d.appendChild(wait); d.appendChild(box); document.body.appendChild(d)
    var mine = frames[frames.length - 1]
    mine.f.style.opacity = '0'; mine.f.style.pointerEvents = 'none'
    mine.ready = function () { clearTimeout(slow); wait.remove(); mine.f.style.opacity = mine.f.style.pointerEvents = '' }
    var s = document.createElement('style')
    s.textContent = 'dialog::backdrop{background:rgba(10,11,15,.72)}.yason-call-ring{width:36px;height:36px;border:3px solid rgba(255,255,255,.25);border-top-color:#fff;border-radius:50%;animation:yason-call-turn .8s linear infinite}@keyframes yason-call-turn{to{transform:rotate(1turn)}}@media(prefers-reduced-motion:reduce){.yason-call-ring{animation-duration:3s}}'
    d.appendChild(s)
    function close() { d.close() }
    mine.close = close // Escape pressed inside the frame
    x.onclick = close
    d.onclick = function (e) { if (e.target === d) close() }
    d.addEventListener('close', function () { clearTimeout(slow); document.documentElement.style.overflow = was; frames = frames.filter(function (y) { return !d.contains(y.f) }); d.remove(); el.focus && el.focus() })
    document.documentElement.style.overflow = 'hidden'
    d.showModal()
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
