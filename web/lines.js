// A line list drawn by WebGPU with the camera the kernel's project() uses.
const code = `
struct Cam { at: vec2f, zoom: f32, pad: f32, size: vec2f }
@group(0) @binding(0) var<uniform> cam: Cam;
@vertex fn vs(@location(0) p: vec2f) -> @builtin(position) vec4f { let s = (p - cam.at) * cam.zoom; return vec4f(s.x / cam.size.x * 2 - 1, 1 - s.y / cam.size.y * 2, 0, 1); }
@fragment fn fs() -> @location(0) vec4f { return vec4f(0.26, 0.88, 0.9, 1); }`
export async function lines(device, format = 'rgba8unorm') {
  const module = device.createShaderModule({ code })
  const pipe = await device.createRenderPipelineAsync({ layout: 'auto', vertex: { module, buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] }, fragment: { module, targets: [{ format }] }, primitive: { topology: 'line-list' } })
  const u = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), bind = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: u } }] })
  return (view, vb, vertices, cam, w, h) => {
    device.queue.writeBuffer(u, 0, new Float32Array([cam.x, cam.y, cam.zoom, 0, w, h, 0, 0]))
    const e = device.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] })
    p.setPipeline(pipe); p.setBindGroup(0, bind); p.setVertexBuffer(0, vb); p.draw(vertices); p.end(); device.queue.submit([e.finish()])
  }
}
