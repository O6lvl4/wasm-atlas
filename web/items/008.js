import * as g from '/build/graphics.js'
import { gpu, buffer, target, show } from '/web/gpu.js'
import { lines } from '/web/lines.js'
export default async ({ canvas }) => {
  await g.init(); const { device, name, errors } = await gpu()
  const n = 10000, w = 800, h = 600, vb = buffer(device, g.segments(n), GPUBufferUsage.VERTEX), draw = await lines(device), t = target(device, w, h), views = []
  // Segment 0 starts at world (10, 20). Its end point must land where the kernel says.
  for (const cam of [{ x: -20, y: -30, zoom: 1 }, { x: -60.5, y: 5.5, zoom: 1 }, { x: 0, y: 0, zoom: 4 }]) {
    const time = performance.now(); draw(t.view, vb, n * 2, cam, w, h); await device.queue.onSubmittedWorkDone(); const ms = performance.now() - time
    const px = await t.pixels(), p = g.project(10, 20, cam.x, cam.y, cam.zoom)
    let lit = 0; for (let i = 0; i < px.length; i += 4) if (px[i + 1]) lit++
    // The first lit pixel of the row the reference line lies on.
    let nearest = null
    for (let y = Math.floor(p.y) - 2; y <= p.y + 2; y++) for (let x = Math.floor(p.x) - 3; x <= p.x + 3; x++) if (x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 1]) { const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y); if (nearest === null || d < nearest.d) nearest = { x, y, d } }
    let before = false; for (let x = 0; x < p.x - 1; x++) for (const y of [Math.floor(p.y) - 1, Math.floor(p.y)]) if (px[(y * w + x) * 4 + 1]) before = true
    views.push({ cam, expected: p, nearest, starts_there: !before, lit, ms }); show(canvas, px, w, h)
  }
  return { gpu: name, lines: n, views, errors }
}
