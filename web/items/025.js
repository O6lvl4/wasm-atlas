import * as s from '/build/signal.js'
import * as g from '/build/graphics.js'
import { W, H, SIDE, square, pick, encode, decode, rgba } from '/web/video.js'
// The reference: the same Sobel outline written out directly in JS.
function reference(p, limit) { const l = (x, y) => { const o = (y * W + x) * 4; return Math.floor((p[o] * 77 + p[o + 1] * 150 + p[o + 2] * 29) / 256) }, out = new Uint8Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { let gx = 0, gy = 0; for (const [d, k] of [[-1, 1], [0, 2], [1, 1]]) { gx += k * (l(x + 1, y + d) - l(x - 1, y + d)); gy += k * (l(x + d, y + 1) - l(x + d, y - 1)) } out[y * W + x] = Math.abs(gx) + Math.abs(gy) >= limit ? 255 : 0 } return out }
export default async ({ canvas }) => {
  await s.init(); await g.init(); const codec = (await pick()).find(c => c.ok).codec, v = await encode(codec, Array.from({ length: 30 }, (_, i) => { const q = square(i); return { i, frame: new VideoFrame(g.box_frame(W, H, q.x, q.y, SIDE, SIDE, 0x112233, 0xffcc66), { format: 'RGBA', codedWidth: W, codedHeight: H, timestamp: Math.round(i * 1e6 / 30) }) } }))
  const out = await decode(v, async f => {
    const i = Math.round(f.timestamp * 30 / 1e6), t = performance.now(), p = await rgba(f), a = performance.now(), o = s.outline(new Uint8Array(p.buffer), W, H, 300), b = performance.now(); f.close()
    const done = new VideoFrame(o, { format: 'RGBA', codedWidth: W, codedHeight: H, timestamp: 0 }); done.close(); const end = performance.now(), r = reference(p, 300); let differ = 0, x0 = W, x1 = 0, y0 = H, y1 = 0
    for (let k = 0; k < r.length; k++) { if (r[k] !== o[k * 4]) differ++; if (o[k * 4]) { const x = k % W, y = (k / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } }
    if (i === 10) canvas(W, H).getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(o), W, H), 0, 0)
    const q = square(i); return { i, differ, off: Math.max(Math.abs(x0 - (q.x - 0.5)), Math.abs(x1 - (q.x + SIDE - 0.5)), Math.abs(y0 - (q.y - 0.5)), Math.abs(y1 - (q.y + SIDE - 0.5))), filter_ms: b - a, whole_ms: end - t }
  })
  return { codec, frames: out }
}
