export default async ({ canvas }) => {
  const N = 100000, W = 800, H = 200, s = new Float32Array(N).map((_, i) => Math.sin(i / 3000) * 0.4 + ((i * 7919) % 100) / 1000), hi = 61803, lo = 27182; s[hi] = 5; s[lo] = -5
  const el = canvas(W, H), w = new Worker('/web/chart-worker.js', { type: 'module' }), off = el.transferControlToOffscreen(); await new Promise((ok, no) => { w.onmessage = ok; w.onerror = e => no(new Error(e.message)); w.postMessage({ canvas: off, samples: s, lo: -5, hi: 5 }, [off]) }); await new Promise(r => setTimeout(r, 200))
  // Read the canvas on the page, the one a person sees.
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(el, 0, 0); const p = x.getImageData(0, 0, W, H).data, lit = y => { const o = []; for (let i = 0; i < W; i++) if (p[(y * W + i) * 4 + 2] > 100) o.push(i); return o }
  return { points: N, columns: W, top_row: lit(0), bottom_row: lit(H - 1), expect_top: Math.floor(hi * W / N), expect_bottom: Math.floor(lo * W / N) }
}
