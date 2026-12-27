import * as g from '/build/graphics.js'
import { show } from '/web/gpu.js'
export default async ({ canvas }) => {
  await g.init(); const w = 320, h = 240, tris = g.fan_picture(w, h, 37)
  const px = g.raster(tris, w, h, false), n = g.raster(tris, w, h, true); show(canvas, px, w, h)
  // Read back through ImageData, the path the picture takes to the screen.
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0)
  const seen = x.getImageData(0, 0, w, h).data, times = {}
  for (let i = 0; i < n.length; i += 4) times[n[i]] = (times[n[i]] ?? 0) + 1
  // Vertices on pixel centres, so every shared edge, straight and diagonal, runs through centres.
  const G = 6, S = 10, rows = []; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const [x0, y0, x1, y1] = [i * S, j * S, (i + 1) * S, (j + 1) * S].map(v => v * 16 + 8); rows.push(...((i + j) % 2 ? [x0, y0, x1, y0, x1, y1, 1, x0, y0, x0, y1, x1, y1, 1] : [x0, y0, x1, y0, x0, y1, 1, x1, y0, x1, y1, x0, y1, 1])) }
  const k = g.raster(new Uint8Array(new Int32Array(rows).buffer), G * S, G * S, true), on_centres = {}; for (let i = 0; i < k.length; i += 4) on_centres[k[i]] = (on_centres[k[i]] ?? 0) + 1
  return { on_centres, triangles: tris.length / 28, painted_times: times, digest: [...new Uint8Array(await crypto.subtle.digest('SHA-256', seen))].map(b => b.toString(16).padStart(2, '0')).join('') }
}
