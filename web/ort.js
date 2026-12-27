import * as ort from '/node_modules/onnxruntime-web/dist/ort.all.bundle.min.mjs'
import * as k from '/build/inference.js'
ort.env.wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/'; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'
export { ort, k }
export const digits = async () => (await (await fetch('/fixtures/digits.json')).json()).map(d => ({ digit: d.digit, grey: Uint8Array.from(atob(d.pixels), c => c.charCodeAt(0)) }))
export const f32 = u => new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength))
export const u8 = f => new Uint8Array(f.buffer, f.byteOffset, f.byteLength)
export async function classify(session, list) {
  const out = []
  for (const d of list) {
    const t = performance.now(), r = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', f32(k.digit_tensor(d.grey)), [1, 1, 28, 28]) }), scores = await r[session.outputNames[0]].getData()
    out.push({ digit: d.digit, guess: k.best(u8(scores), 1)[0].label, scores: [...scores], ms: performance.now() - t })
  }
  return out
}
export const worst = (a, b) => Math.max(...a.flatMap((x, i) => x.scores.map((s, j) => Math.abs(s - b[i].scores[j]))))
