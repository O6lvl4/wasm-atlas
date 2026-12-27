import * as s from '/build/signal.js'
export default async ({ canvas }) => {
  await s.init(); const N = 2048, out = []
  for (const rate of [44100, 48000]) {
    const x = new Float32Array(N).map((_, i) => 0.7 * Math.sin(2 * Math.PI * 1000 * i / rate)), t = performance.now(), m = s.spectrum(new Uint8Array(x.buffer)), ms = performance.now() - t, mag = new Float32Array(m.buffer, m.byteOffset, m.byteLength / 4)
    // A plain DFT of the same windowed block, to hold the FFT to.
    let worst = 0; for (const k of [0, 1, 40, 43, 46, 500, 1024]) { let re = 0, im = 0; for (let i = 0; i < N; i++) { const w = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); re += w * Math.cos(2 * Math.PI * k * i / N); im -= w * Math.sin(2 * Math.PI * k * i / N) } worst = Math.max(worst, Math.abs(Math.hypot(re, im) - mag[k])) }
    const c = canvas(1025, 160).getContext('2d'), top = Math.max(...mag); c.fillStyle = '#42e0e7'; mag.forEach((v, k) => c.fillRect(k, 160 - v / top * 150, 1, v / top * 150))
    out.push({ rate, bin: s.loudest(m), exact: 1000 * N / rate, drawn: c.getImageData(s.loudest(m), 12, 1, 1).data[3] > 0, dft_difference: worst, ms })
  }
  return { runs: out }
}
