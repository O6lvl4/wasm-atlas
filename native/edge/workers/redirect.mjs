// Item 75, the Workers side: the adapter around kernels/edge/src/redirect.almd.
import wasm from './redirect.wasm'
import { init, status, location } from './redirect.js'
await init(wasm)
export default {
  fetch(request) {
    const to = location(request.url)
    return new Response(null, { status: status(request.url), headers: to ? { location: to } : {} })
  },
}
