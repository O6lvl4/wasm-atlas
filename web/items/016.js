import { ort, k, digits, classify } from '/web/ort.js'
const MODEL = '/.tools/models/mnist.onnx', RT = '/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm'
export default async () => {
  await k.init(); const c = await caches.open('atlas-016'); await c.addAll([MODEL, '/fixtures/digits.json', RT, RT.replace('.wasm', '.mjs')])
  // Called by the check after the network is gone: everything comes out of the cache.
  globalThis.offline = async () => {
    const reach = await fetch(MODEL + '?' + Math.random()).then(() => true, () => false), get = async u => (await caches.match(u)).arrayBuffer()
    ort.env.wasm.wasmBinary = await get(RT); ort.env.wasm.wasmPaths = { mjs: URL.createObjectURL(new Blob([await get(RT.replace('.wasm', '.mjs'))], { type: 'text/javascript' })) }
    const s = await ort.InferenceSession.create(await get(MODEL), { executionProviders: ['wasm'] })
    const list = JSON.parse(new TextDecoder().decode(await get('/fixtures/digits.json'))).map(d => ({ digit: d.digit, grey: Uint8Array.from(atob(d.pixels), c => c.charCodeAt(0)) }))
    return { reach, bytes: (await get(MODEL)).byteLength, answers: (await classify(s, list)).map(({ digit, guess, ms }) => ({ digit, guess, ms })) }
  }
  return { cached: true }
}
