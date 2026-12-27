// The offline copy for item 30: everything the page needs, answered from the cache first.
const NAME = 'atlas-030', FILES = ['/web/offline.html', '/build/tables.js', '/build/tables.wasm']
addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => skipWaiting())))
addEventListener('activate', e => e.waitUntil(clients.claim()))
addEventListener('fetch', e => { if (FILES.includes(new URL(e.request.url).pathname)) e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r ?? fetch(e.request))) })
