// Item 71. JavaScript because a Worker's entry, and its .wasm import, are ES modules. Reading
// the query, converting and answering are kernels/edge/src/units.almd; units.js is Almide's glue.
import wasm from './units.wasm'
import { init, status, body } from './units.js'
await init(wasm)
export default {
  fetch: request => new Response(body(request.url), { status: status(request.url), headers: { 'content-type': 'application/json' } }),
}
