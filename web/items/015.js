import * as g from '/build/graphics.js'
import { gpu, buffer, target, show, i32 } from '/web/gpu.js'
export default async ({ canvas }) => {
  await g.init(); const { device, name, errors } = await gpu(), sizes = []
  const module = device.createShaderModule({ code: `struct O { @builtin(position) p: vec4f, @location(0) @interpolate(flat) c: u32 } @group(0) @binding(0) var<uniform> size: vec4f;
@vertex fn vs(@builtin(vertex_index) v: u32, @location(0) box: vec4i, @location(1) c: u32) -> O { let k = array(vec2f(0,0),vec2f(1,0),vec2f(0,1),vec2f(0,1),vec2f(1,0),vec2f(1,1))[v]; let q = vec2f(box.xy) + k * vec2f(box.zw); return O(vec4f(q.x/size.x*2-1, 1-q.y/size.y*2, 0, 1), c); }
@fragment fn fs(o: O) -> @location(0) vec4f { return vec4f(f32(o.c >> 16u), f32((o.c >> 8u) & 255u), f32(o.c & 255u), 255) / 255; }` })
  const pipe = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module, buffers: [{ arrayStride: 20, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'sint32x4' }, { shaderLocation: 1, offset: 16, format: 'uint32' }] }] }, fragment: { module, targets: [{ format: 'rgba8unorm' }] } })
  for (const [w, h] of [[400, 300], [800, 600], [1600, 1200], [3200, 2400]]) {
    let t = performance.now(); const cpu = g.paint(w, h), cpu_ms = performance.now() - t
    const to = target(device, w, h); t = performance.now(); const boxes = g.scene_boxes(w, h), vb = buffer(device, boxes, GPUBufferUsage.VERTEX), u = buffer(device, new Float32Array([w, h, 0, 0]), GPUBufferUsage.UNIFORM)
    const e = device.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: to.view, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pipe); p.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: u } }] })); p.setVertexBuffer(0, vb); p.draw(6, boxes.length / 20); p.end(); device.queue.submit([e.finish()]); await device.queue.onSubmittedWorkDone(); const gpu_ms = performance.now() - t
    const px = await to.pixels(); let differ = 0; for (let i = 0; i < px.length; i++) if (px[i] !== cpu[i]) differ++
    // Click targets, found by looking at either picture: the button's own colour, asked of the kernel.
    const clicks = px => { const ids = {}; for (let y = 2; y < h; y += Math.ceil(h / 60)) for (let x = 2; x < w; x += Math.ceil(w / 80)) { const o = (y * w + x) * 4; if (px[o] === 0x2A && px[o + 1] === 0x6F && px[o + 2] === 0x77) { const id = g.hit(w, h, x, y); ids[id] = (ids[id] ?? 0) + 1 } } return ids }
    if (w === 400) { show(canvas, cpu, w, h); show(canvas, px, w, h) }
    sizes.push({ w, h, differ, cpu_ms, gpu_ms, clicks_cpu: clicks(cpu), clicks_gpu: clicks(px) })
  }
  return { gpu: name, sizes, errors }
}
