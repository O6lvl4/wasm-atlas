import * as g from '/build/graphics.js'
import { gpu, buffer, target, show } from '/web/gpu.js'
import { lines } from '/web/lines.js'
export default async ({ canvas }) => {
  await g.init(); const { device, name, errors } = await gpu()
  const n = 20000, w = 640, h = 640, base = g.vertices(n), cam = { x: -1, y: -1, zoom: 320 }, draw = await lines(device)
  const part = buffer(device, base, GPUBufferUsage.VERTEX), full = buffer(device, base, GPUBufferUsage.VERTEX), all = new Float32Array(base.buffer.slice(base.byteOffset, base.byteOffset + base.byteLength))
  const a = target(device, w, h), b = target(device, w, h); let partial = 0, whole = 0, differ = 0, moved = 0, px, before
  draw(a.view, part, n, cam, w, h); before = await a.pixels()
  for (let step = 1; step <= 10; step++) {
    const list = g.moves(n, 100, step); moved = list.length
    for (const m of list) { all[m.index * 2] = m.x; all[m.index * 2 + 1] = m.y; device.queue.writeBuffer(part, m.index * 8, new Float32Array([m.x, m.y])); partial += 8 }
    device.queue.writeBuffer(full, 0, all); whole += all.byteLength
    draw(a.view, part, n, cam, w, h); px = await a.pixels(); draw(b.view, full, n, cam, w, h); const q = await b.pixels()
    for (let i = 0; i < px.length; i++) if (px[i] !== q[i]) differ++
  }
  let changed = 0; for (let i = 0; i < px.length; i++) if (px[i] !== before[i]) changed++
  show(canvas, px, w, h)
  return { gpu: name, vertices: n, moved, differ, changed, partial_bytes: partial, full_bytes: whole, errors }
}
