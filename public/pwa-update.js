// Registers the service worker and shows an "Update now" banner when a new version is ready.
//
// This is a plain, unbundled static file (loaded via a <script> tag in index.html) rather than
// TypeScript imported into the main app bundle. That's deliberate: this project's build (Vite 8
// on its new Rolldown bundler) was silently eliminating this exact logic no matter how it was
// written or where it was called from — confirmed even for a bare top-level console.log, even
// unminified, even from inside a React effect. Keeping it outside the bundled/tree-shaken graph
// entirely sidesteps that bug rather than fighting it.
//
// A new version never swaps in under a screen the user is actively using: the worker sits in
// "waiting" (see src/sw.ts, which only calls self.skipWaiting() on an explicit SKIP_WAITING message).
// It is applied automatically at safe moments — right at app start (nothing typed yet) and when the
// app goes to the background — otherwise the user can tap "Update now" on the banner.
// Update checks happen on load (registration itself), whenever the tab/PWA returns to the
// foreground, and every 30 minutes while it's open.
(function () {
  if (!('serviceWorker' in navigator)) return
  // A customer opening an invoice or quote link shouldn't have the whole app installed on their phone.
  if (/^\/[iq]\//.test(window.location.pathname)) return

  var UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000
  var reloaded = false
  // Set as soon as anything is typed or changed on the page. A reload would throw that away,
  // so while this is true the update is only applied when the person taps "Update now".
  var dirty = false
  var userAccepted = false

  document.addEventListener('input', function () { dirty = true }, true)
  document.addEventListener('change', function () { dirty = true }, true)

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (reloaded) return
    if (dirty && !userAccepted) return
    reloaded = true
    window.location.reload()
  })

  function showUpdateBanner(waitingWorker) {
    if (document.getElementById('pwa-update-banner')) return

    var banner = document.createElement('div')
    banner.id = 'pwa-update-banner'
    banner.setAttribute(
      'style',
      'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);' +
        'z-index:2147483647;display:flex;align-items:center;gap:12px;' +
        'background:#fff;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;' +
        'box-shadow:0 10px 25px -5px rgba(0,0,0,0.15),0 8px 10px -6px rgba(0,0,0,0.1);' +
        'padding:10px 14px;font:500 13px/1.4 Inter,system-ui,-apple-system,sans-serif;' +
        'max-width:calc(100vw - 32px);'
    )

    var label = document.createElement('span')
    label.textContent = 'A new version is available'
    banner.appendChild(label)

    var button = document.createElement('button')
    button.textContent = 'Update now'
    button.setAttribute(
      'style',
      'background:#2563eb;color:#fff;border:none;border-radius:8px;padding:6px 12px;' +
        'font:600 13px/1.4 Inter,system-ui,-apple-system,sans-serif;cursor:pointer;white-space:nowrap;'
    )
    button.addEventListener('click', function () {
      userAccepted = true
      waitingWorker.postMessage({ type: 'SKIP_WAITING' })
      button.disabled = true
      button.textContent = 'Updating…'
    })
    banner.appendChild(button)

    document.body.appendChild(banner)
  }

  var pendingWorker = null
  function applyNow(worker) {
    worker.postMessage({ type: 'SKIP_WAITING' })
  }

  // Apply a waiting update when the app is backgrounded — but only if nothing has been typed on the
// page, otherwise switching tabs mid-form would reload it and lose the work.
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && pendingWorker && !dirty) applyNow(pendingWorker)
  })

  navigator.serviceWorker
    .register('/sw.js')
    .then(function (registration) {
      if (registration.waiting && navigator.serviceWorker.controller) {
        // Found at app start: nothing has been typed yet, so swap straight away.
        pendingWorker = registration.waiting
        applyNow(registration.waiting)
      }

      registration.addEventListener('updatefound', function () {
        var newWorker = registration.installing
        if (!newWorker) return
        newWorker.addEventListener('statechange', function () {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            pendingWorker = newWorker
            showUpdateBanner(newWorker)
          }
        })
      })

      setInterval(function () {
        registration.update().catch(function () {})
      }, UPDATE_CHECK_INTERVAL_MS)

      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
          registration.update().catch(function () {})
        }
      })
    })
    .catch(function (error) {
      console.error('Service worker registration failed', error)
    })
})()
