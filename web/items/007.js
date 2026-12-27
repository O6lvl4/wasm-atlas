import * as g from '/build/graphics.js'
import { gpu, buffer, read, show, median } from '/web/gpu.js'
export default async ({ canvas }) => {
  await g.init(); const { device, name, errors } = await gpu()
  const w = 256, h = 192, src = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) src.set([(x * 9) ^ (y * 5), (x * y) >> 3, (x & 16) ^ (y & 16) ? 255 : 0, 255], (y * w + x) * 4)
  const plan = g.blur_plan(3), t0 = performance.now(), cpu = g.blur(src, w, h, plan.radius), cpu_ms = performance.now() - t0
  const module = device.createShaderModule({ code: `
@group(0) @binding(0) var<storage,read> src: array<u32>;
@group(0) @binding(1) var<storage,read_write> dst: array<u32>;
@group(0) @binding(2) var<uniform> p: vec4i;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let at = vec2i(id.xy); if (at.x >= p.x || at.y >= p.y) { return; }
  var sum = vec4u(0);
  for (var dy = -p.z; dy <= p.z; dy++) { for (var dx = -p.z; dx <= p.z; dx++) {
    let q = clamp(at + vec2i(dx, dy), vec2i(0), p.xy - 1); let v = src[q.y * p.x + q.x];
    sum += vec4u(v & 255u, (v >> 8u) & 255u, (v >> 16u) & 255u, v >> 24u); } }
  let n = u32(p.w); let o = (sum + n / 2u) / n;
  dst[at.y * p.x + at.x] = o.x | (o.y << 8u) | (o.z << 16u) | (o.w << 24u);
}` })
  const pipe = await device.createComputePipelineAsync({ layout: 'auto', compute: { module } })
  const run = async () => {
    const t = performance.now(), a = buffer(device, src, GPUBufferUsage.STORAGE), u = buffer(device, new Int32Array([w, h, plan.radius, plan.count]), GPUBufferUsage.UNIFORM)
    const d = device.createBuffer({ size: src.length, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), e = device.createCommandEncoder(), c = e.beginComputePass()
    c.setPipeline(pipe); c.setBindGroup(0, device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [a, d, u].map((b, i) => ({ binding: i, resource: { buffer: b } })) }))
    c.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); c.end(); device.queue.submit([e.finish()])
    const out = new Uint8Array(await read(device, d, src.length)); return [out, performance.now() - t]
  }
  const runs = []; let out; for (let i = 0; i < 9; i++) { const [o, t] = await run(); out = o; runs.push(t) }
  let max = 0; for (let i = 0; i < out.length; i++) max = Math.max(max, Math.abs(out[i] - cpu[i]))
  show(canvas, src, w, h); show(canvas, out, w, h)
  return { gpu: name, plan, max_difference: max, cpu_ms, gpu_with_transfer_ms: median(runs), errors }
}
