import { ort, k, f32, u8 } from '/web/ort.js'
import { gpu, show } from '/web/gpu.js'
export default async ({ canvas }) => {
  await k.init(); const { name } = await gpu(), N = 224, pics = []
  // Drawn and normalized in Almide; the comparison is between providers, not against a label.
  for (const kind of [0, 1, 2]) { const p = k.picture(kind, N); show(canvas, p, N, N); pics.push(f32(k.image_tensor(p))) }
  const out = {}
  for (const ep of ['wasm', 'webgpu']) {
    let t = performance.now(); const s = await ort.InferenceSession.create('/.tools/models/mobilenet.onnx', { executionProviders: [ep] }), load = performance.now() - t, times = [], tops = []
    for (let i = 0; i < 21; i++) { t = performance.now(); const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', pics[i % 3], [1, 3, N, N]) }), v = await r[s.outputNames[0]].getData(); times.push(performance.now() - t); if (i < 3) tops.push(k.best(u8(v), 5)) }
    out[ep] = { load_ms: load, first_ms: times[0], later_ms: times.slice(1).sort((a, b) => a - b)[10], tops }
  }
  return { gpu: name, ...out }
}
