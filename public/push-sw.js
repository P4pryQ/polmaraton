/* Dołączane do service workera (workbox importScripts). Odbiera Web Push i otwiera aplikację po kliknięciu. */
self.addEventListener('push', (event) => {
  let d = {}
  try {
    d = event.data ? event.data.json() : {}
  } catch {
    d = { title: 'Plan półmaraton', body: event.data ? event.data.text() : '' }
  }
  const scope = self.registration.scope
  event.waitUntil(
    self.registration.showNotification(d.title || 'Plan półmaraton', {
      body: d.body || '',
      tag: d.tag || 'polmaraton',
      renotify: true,
      icon: scope + 'icons/icon-192.png',
      badge: scope + 'icons/badge-96.png',
      vibrate: [120, 60, 120],
      data: { url: new URL(d.url || './#dzis', scope).href },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.registration.scope) && 'focus' in c) {
          if ('navigate' in c) c.navigate(url).catch(() => {})
          return c.focus()
        }
      }
      return self.clients.openWindow(url)
    }),
  )
})
