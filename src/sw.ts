/// <reference lib="webworker" />
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare let self: ServiceWorkerGlobalScope

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

const NAVIGATION_TIMEOUT_MS = 4000

/** Opening any page: use the live version when there's signal, or the saved copy of the app when there isn't (or it's crawling). */
async function openPage(request: Request): Promise<Response> {
  const saved = () => matchPrecache('/index.html')
  try {
    const live = fetch(request)
    live.catch(() => {})
    const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, NAVIGATION_TIMEOUT_MS))
    return (await Promise.race([live, timeout])) ?? (await saved()) ?? (await live)
  } catch {
    return (await saved()) ?? Response.error()
  }
}

// Customer links (/i/, /q/) are left alone — they're useless without a connection anyway.
registerRoute(new NavigationRoute(({ request }) => openPage(request), { denylist: [/^\/[iq]\//] }))

// Stay in the "waiting" state until the page explicitly asks us to take over (see the
// "Update now" flow in main.tsx) — activating immediately would swap a signed-in tab's
// JS/CSS out from under the user without warning.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

interface PushPayload {
  title: string
  body: string
  url: string
}

self.addEventListener('push', (event) => {
  if (!event.data) return
  let payload: PushPayload
  try {
    payload = event.data.json()
  } catch {
    return
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon-192.png',
      data: { url: payload.url },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data?.url as string) ?? '/field'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(url)
          return client.focus()
        }
      }
      return self.clients.openWindow(url)
    })
  )
})
