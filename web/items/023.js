const RATE = 48000
export default async () => {
  const module = await WebAssembly.compileStreaming(fetch('/build/signal.wasm')), out = []
  // Blocks of any length go in; the worklet takes 128 at a time. Sample i carries the value i / 2^20.
  for (const [block, size, total] of [[64, 4096, 3000], [100, 4096, 3000], [441, 4096, 4000], [1024, 4096, 4096], [1000, 2048, 6000]]) {
    const ctx = new OfflineAudioContext(1, 12800, RATE); await ctx.audioWorklet.addModule('/web/worklet.js')
    const n = new AudioWorkletNode(ctx, 'ring', { numberOfInputs: 0, processorOptions: { module, size } }); n.connect(ctx.destination); await new Promise(ok => n.port.onmessage = ok)
    for (let i = 0; i < total; i += block) n.port.postMessage(Float32Array.from({ length: Math.min(block, total - i) }, (_, j) => (i + j + 1) / 2 ** 20))
    const stat = () => new Promise(ok => { n.port.onmessage = e => ok(e.data); n.port.postMessage('stats') }); const before = await stat()
    const d = (await ctx.startRendering()).getChannelData(0), heard = [...d].filter(x => x !== 0).map(x => Math.round(x * 2 ** 20)), after = await stat()
    out.push({ block, size, total, heard: heard.length, first: heard[0], in_order: heard.every((x, i) => i === 0 || x > heard[i - 1]), unbroken: heard.every((x, i) => x === i + 1), dropped: after.dropped, missing: after.missing, longest_delay: Math.max(after.max, before.written - before.read) })
  }
  return { runs: out }
}
