// Item 72. JavaScript because the Cache API is a JavaScript API. What counts as the same
// page, and the page, are kernels/edge/src/cachekey.almd.
import wasm from './cachekey.wasm'
import { init, cache_key, page } from './cachekey.js'
await init(wasm)
let rendered = 0
export default {
  async fetch(request, env, ctx) {
    const key = cache_key(request.url, request.headers.get('accept-language') ?? '')
    const hit = await caches.default.match(key)
    if (hit) { const r = new Response(hit.body, hit); r.headers.set('x-cache', 'HIT'); return r }
    const fresh = new Response(page(key, ++rendered),
      { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-cache-key': key } })
    await caches.default.put(key, fresh.clone())
    fresh.headers.set('x-cache', 'MISS')
    return fresh
  },
}
