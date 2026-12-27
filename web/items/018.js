import { ort, k, f32, u8 } from '/web/ort.js'
import { gpu } from '/web/gpu.js'
export default async ({ canvas }) => {
  await k.init(); const { name } = await gpu(), N = 224, pics = []
  // Three drawn pictures; the comparison is between providers, not against a label.
  for (const draw of [x => { x.fillStyle = '#48c'; x.fillRect(0, 0, N, N); x.fillStyle = '#f80'; x.beginPath(); x.arc(112, 112, 70, 0, 7); x.fill() }, x => { for (let i = 0; i < 14; i++) for (let j = 0; j < 14; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 16, j * 16, 16, 16) } }, x => { const g = x.createLinearGradient(0, 0, 0, N); g.addColorStop(0, '#8cf'); g.addColorStop(.6, '#fff'); g.addColorStop(.61, '#274'); g.addColorStop(1, '#130'); x.fillStyle = g; x.fillRect(0, 0, N, N) }]) {
    const x = canvas(N, N).getContext('2d'); draw(x); const p = x.getImageData(0, 0, N, N).data, t = new Float32Array(3 * N * N), m = [.485, .456, .406], s = [.229, .224, .225]
    for (let c = 0; c < 3; c++) for (let i = 0; i < N * N; i++) t[c * N * N + i] = (p[i * 4 + c] / 255 - m[c]) / s[c]
    pics.push(t)
  }
  const out = {}
  for (const ep of ['wasm', 'webgpu']) {
    let t = performance.now(); const s = await ort.InferenceSession.create('/.tools/models/mobilenet.onnx', { executionProviders: [ep] }), load = performance.now() - t, times = [], tops = []
    for (let i = 0; i < 21; i++) { t = performance.now(); const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', pics[i % 3], [1, 3, N, N]) }), v = await r[s.outputNames[0]].getData(); times.push(performance.now() - t); if (i < 3) tops.push(k.best(u8(v), 5)) }
    out[ep] = { load_ms: load, first_ms: times[0], later_ms: times.slice(1).sort((a, b) => a - b)[10], tops }
  }
  return { gpu: name, ...out }
}
