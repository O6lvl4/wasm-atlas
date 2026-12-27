// The SIMD kernel's tensor against the same formula in f64.
export default async () => {
  const { instance: { exports: x } } = await WebAssembly.instantiateStreaming(fetch('/build/simd.wasm')), mean = [.485, .456, .406], std = [.229, .224, .225], out = []
  for (const [w, h] of [[224, 224], [33, 7], [1, 1], [5, 1]]) {
    const n = w * h, src = x.alloc(n * 4), dst = x.alloc(n * 12), m = x.alloc(12), s = x.alloc(12), px = new Uint8Array(x.memory.buffer, src, n * 4)
    for (let i = 0; i < px.length; i++) px[i] = (i * 73 + (i >> 5) * 11) & 255
    new Float32Array(x.memory.buffer, m, 3).set(mean); new Float32Array(x.memory.buffer, s, 3).set(std)
    const t = performance.now(); x.normalize_simd(src, n, dst, m, s); const ms = performance.now() - t, got = new Float32Array(x.memory.buffer, dst, n * 3); let worst = 0
    for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) worst = Math.max(worst, Math.abs(got[c * n + i] - (px[i * 4 + c] / 255 - mean[c]) / std[c]))
    out.push({ w, h, elements: n * 3, worst, ms })
  }
  return { cases: out }
}
