import * as g from '/build/graphics.js'
import { gpu, buffer, read, f32 } from '/web/gpu.js'
export default async () => {
  await g.init(); const { device, name, errors } = await gpu()
  const n = 10000, src = g.vertices(n), t = performance.now()
  const b = buffer(device, src, GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC); await device.queue.onSubmittedWorkDone()
  const upload = performance.now() - t, a = f32(src), back = new Float32Array(await read(device, b, src.byteLength))
  let differ = 0; for (let i = 0; i < a.length; i++) if (!Object.is(a[i], back[i])) differ++
  return { gpu: name, vertices: back.length / 2, differ, samples: [0, 1234, 9999].map(i => [i, a[i * 2], a[i * 2 + 1], back[i * 2], back[i * 2 + 1]]), upload_ms: upload, errors }
}
