const cacheConfig = {
    name: 'bellschedule-cache-v112',
    assets: [
        './',
        './index.html',
        './manifest.json'
    ]
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(cacheConfig.name).then((cache) => {
            return cache.addAll(cacheConfig.assets)
        })
    )
    self.skipWaiting()
})

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames
                    .filter((name) => name !== cacheConfig.name)
                    .map((name) => caches.delete(name))
            )
        })
    )
    self.clients.claim()
})

function isCacheableResponse(response) {
    if (!response) return false
    // 200 — обычный ответ; 0 — opaque-ответ от стороннего источника без CORS-заголовков
    if (response.status !== 200 && response.status !== 0) return false
    return response.type === 'basic' || response.type === 'cors' || response.type === 'opaque'
}

self.addEventListener('fetch', (event) => {
    const request = event.request
    if (request.method !== 'GET') return

    // Chrome иногда кидает запросы с only-if-cached и mode !== 'same-origin' — пропускаем их
    if (request.cache === 'only-if-cached' && request.mode !== 'same-origin') {
        return
    }

    event.respondWith((async () => {
        const cache = await caches.open(cacheConfig.name)
        const cachedResponse = await cache.match(request)

        const networkPromise = fetch(request)
            .then((networkResponse) => {
                if (isCacheableResponse(networkResponse)) {
                    cache.put(request, networkResponse.clone()).catch(() => {})
                }
                return networkResponse
            })
            .catch(() => null)

        // Если интернет есть и ответ пришёл — вернём актуальную сеть (и параллельно обновим кэш)
        // Если сети нет — отдадим закэшированное
        if (cachedResponse) {
            // Фоново пробуем обновить кэш при наличии сети, не тормозя UI
            event.waitUntil(networkPromise)
            return cachedResponse
        }

        const networkResponse = await networkPromise
        if (networkResponse) {
            return networkResponse
        }

        if (request.mode === 'navigate') {
            return (await cache.match('./index.html')) || (await cache.match('./'))
        }

        return new Response('Offline', {
            status: 503,
            statusText: 'Service Unavailable'
        })
    })())
})