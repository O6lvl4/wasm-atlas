// What the WebGPU items share. A device here is real or absent; nothing is emulated.
export async function gpu() {
  const adapter = await navigator.gpu?.requestAdapter()
  if (!adapter) throw new Error('WebGPU has no adapter here')
  const device = await adapter.requestDevice()
  const errors = []; device.onuncapturederror = e => errors.push(e.error.message)
  const i = adapter.info
  return { device, errors, name: [i.vendor, i.architecture, i.description].filter(Boolean).join(' ') }
}
export function buffer(device, data, usage) {
  const b = device.createBuffer({ size: Math.ceil(data.byteLength / 4) * 4, usage: usage | GPUBufferUsage.COPY_DST })
  device.queue.writeBuffer(b, 0, data); return b
}
export async function read(device, src, size) {
  const b = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
  const e = device.createCommandEncoder(); e.copyBufferToBuffer(src, 0, b, 0, size); device.queue.submit([e.finish()])
  await b.mapAsync(GPUMapMode.READ); const out = b.getMappedRange().slice(0); b.destroy(); return out
}
// A texture to draw into and read back as tight RGBA.
export function target(device, w, h) {
  const t = device.createTexture({ size: [w, h], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC })
  return { texture: t, view: t.createView(), async pixels() {
    const row = Math.ceil(w * 4 / 256) * 256, b = device.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ })
    const e = device.createCommandEncoder(); e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: row }, [w, h]); device.queue.submit([e.finish()])
    await b.mapAsync(GPUMapMode.READ); const src = new Uint8Array(b.getMappedRange()), out = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) out.set(src.subarray(y * row, y * row + w * 4), y * w * 4)
    b.destroy(); return out } }
}
export function show(canvas, px, w, h) { canvas(w, h).getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0) }
export const f32 = u8 => new Float32Array(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength))
export const i32 = u8 => new Int32Array(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength))
export const median = xs => [...xs].sort((a, b) => a - b)[xs.length >> 1]
