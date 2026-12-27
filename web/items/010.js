import * as g from '/build/graphics.js'
import { gpu, buffer, read, target, show } from '/web/gpu.js'
export default async ({ canvas }) => {
  await g.init(); const { device, name, errors } = await gpu()
  const n = 10000, w = 512, h = 512, frames = 100
  const pos = buffer(device, g.vertices(n), GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_SRC)
  const count = buffer(device, new Uint32Array(1), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC)
  // Every mapping of a buffer, the only road back to the CPU, is counted.
  let maps = 0; const map = GPUBuffer.prototype.mapAsync; GPUBuffer.prototype.mapAsync = function (...a) { maps++; return map.apply(this, a) }
  const cm = device.createShaderModule({ code: `@group(0) @binding(0) var<storage,read_write> p: array<vec2f>; @group(0) @binding(1) var<storage,read_write> alive: atomic<u32>;
@compute @workgroup_size(64) fn step(@builtin(global_invocation_id) id: vec3u) { if (id.x >= arrayLength(&p)) { return; } let q = p[id.x]; let c = cos(0.02); let s = sin(0.02); p[id.x] = vec2f(q.x * c - q.y * s, q.x * s + q.y * c); }
@compute @workgroup_size(64) fn tally(@builtin(global_invocation_id) id: vec3u) { if (id.x < arrayLength(&p) && all(abs(p[id.x]) <= vec2f(1))) { atomicAdd(&alive, 1u); } }` })
  const rm = device.createShaderModule({ code: `@vertex fn vs(@location(0) p: vec2f) -> @builtin(position) vec4f { return vec4f(p, 0, 1); } @fragment fn fs() -> @location(0) vec4f { return vec4f(1, .83, .4, 1); }` })
  const layout = device.createBindGroupLayout({ entries: [0, 1].map(binding => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } })) }), pl = device.createPipelineLayout({ bindGroupLayouts: [layout] })
  const step = device.createComputePipeline({ layout: pl, compute: { module: cm, entryPoint: 'step' } }), tally = device.createComputePipeline({ layout: pl, compute: { module: cm, entryPoint: 'tally' } })
  const bind = device.createBindGroup({ layout, entries: [pos, count].map((b, i) => ({ binding: i, resource: { buffer: b } })) })
  const render = device.createRenderPipeline({ layout: 'auto', vertex: { module: rm, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] }, fragment: { module: rm, targets: [{ format: 'rgba8unorm' }] }, primitive: { topology: 'point-list' } })
  const t = target(device, w, h), start = performance.now()
  for (let f = 0; f < frames; f++) {
    const e = device.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(step); c.setBindGroup(0, bind); c.dispatchWorkgroups(Math.ceil(n / 64)); c.end()
    const r = e.beginRenderPass({ colorAttachments: [{ view: t.view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }); r.setPipeline(render); r.setVertexBuffer(0, pos); r.draw(n); r.end(); device.queue.submit([e.finish()])
    await new Promise(requestAnimationFrame)
  }
  await device.queue.onSubmittedWorkDone(); const during = maps, ms = (performance.now() - start) / frames
  const e = device.createCommandEncoder(), c = e.beginComputePass(); c.setPipeline(tally); c.setBindGroup(0, bind); c.dispatchWorkgroups(Math.ceil(n / 64)); c.end(); device.queue.submit([e.finish()])
  const alive = new Uint32Array(await read(device, count, 4))[0], end = new Float32Array(await read(device, pos, n * 8)), from = new Float32Array(g.vertices(n).buffer.slice(0))
  // After 100 turns of 0.02 rad a particle sits where turning it once by 2 rad puts it.
  const v = g.vertices(n), s = new DataView(v.buffer, v.byteOffset), i = 7777, x = s.getFloat32(i * 8, true), y = s.getFloat32(i * 8 + 4, true)
  const off = Math.hypot(end[i * 2] - (x * Math.cos(2) - y * Math.sin(2)), end[i * 2 + 1] - (x * Math.sin(2) + y * Math.cos(2)))
  show(canvas, await t.pixels(), w, h)
  return { gpu: name, particles: n, frames, readbacks_during_frames: during, alive, drift: off, frame_ms: ms, errors }
}
