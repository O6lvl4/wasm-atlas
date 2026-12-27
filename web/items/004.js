// The page is cut into rows; workers on one shared memory take rows until none are left.
const W = 960, H = 640, LIMIT = 600
export default async ({ canvas }) => {
  if (!crossOriginIsolated) return { error: 'not cross-origin isolated' }
  const module = await WebAssembly.compileStreaming(fetch('/build/tiles.wasm'))
  const src = `onmessage=async e=>{if(e.data.module){self.x=(await WebAssembly.instantiate(e.data.module,{env:{memory:e.data.memory}})).exports;postMessage('ready')}else postMessage(self.x.work(${W},${H},${LIMIT}))}`
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))
  const next = (w, m) => new Promise(ok => { w.onmessage = e => ok(e.data); w.postMessage(m) })
  const out = []
  for (const n of [1, 2, 4]) {
    const memory = new WebAssembly.Memory({ initial: 64, maximum: 1024, shared: true })
    const ws = Array.from({ length: n }, () => new Worker(url))
    await Promise.all(ws.map(w => next(w, { module, memory })))
    const times = []; let rows
    for (let i = 0; i < 12; i++) {
      Atomics.store(new Int32Array(memory.buffer), 0, 0)
      const t = performance.now(); rows = await Promise.all(ws.map(w => next(w, {}))); times.push(performance.now() - t)
    }
    const px = new Uint8ClampedArray(memory.buffer, 64, W * H * 4).slice()
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', px))].map(b => b.toString(16).padStart(2, '0')).join('')
    if (n === 4) canvas(W, H).getContext('2d').putImageData(new ImageData(px, W, H), 0, 0)
    ws.forEach(w => w.terminate())
    out.push({ workers: n, frame_ms: times.sort((a, b) => a - b)[6], rows, digest })
  }
  return { shared: true, runs: out }
}
