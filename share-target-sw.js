// Only drafts live in CacheStorage. Saved entries still use Life OS's existing IndexedDB.
const SHARE_CACHE = 'life-os-share-drafts-v1'
const SHARE_LIMIT = 10_000
const SHARE_TTL = 24 * 60 * 60 * 1000

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (
    event.request.method !== 'POST' ||
    url.origin !== self.location.origin ||
    url.pathname !== '/life-os-share'
  )
    return
  event.respondWith(
    (async () => {
      try {
        const contentLength = Number(event.request.headers.get('Content-Length'))
        if (contentLength > SHARE_LIMIT * 3)
          return Response.redirect(new URL('/?shareError=invalid', self.location.origin), 303)
        const form = await event.request.formData()
        const field = (key) => {
          const value = form.get(key)
          return typeof value === 'string' ? value.trim() : ''
        }
        const draft = {
          title: field('title'),
          text: field('text'),
          url: field('url'),
          createdAt: Date.now(),
        }
        if (
          ![draft.title, draft.text, draft.url].some(Boolean) ||
          [draft.title, draft.text, draft.url].some((value) => value.length > SHARE_LIMIT) ||
          JSON.stringify(draft).length > SHARE_LIMIT * 2
        )
          return Response.redirect(new URL('/?shareError=invalid', self.location.origin), 303)

        const cache = await caches.open(SHARE_CACHE)
        const pending = await cache.keys()
        for (const request of pending) {
          const response = await cache.match(request)
          const created = Number(response?.headers.get('X-Life-OS-Created'))
          if (!created || Date.now() - created > SHARE_TTL) await cache.delete(request)
        }
        const remaining = await cache.keys()
        if (remaining.length >= 20) await cache.delete(remaining[0])
        const token = crypto.randomUUID()
        await cache.put(
          new Request(new URL(`/__life-os-share-draft/${token}`, self.location.origin)),
          new Response(JSON.stringify(draft), {
            headers: {
              'Content-Type': 'application/json',
              'X-Life-OS-Created': String(draft.createdAt),
            },
          }),
        )
        return Response.redirect(new URL(`/?share=${token}`, self.location.origin), 303)
      } catch {
        return Response.redirect(new URL('/?shareError=unavailable', self.location.origin), 303)
      }
    })(),
  )
})
