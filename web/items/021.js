const RATE = 48000, BY = 0.5
export default async () => {
  const module = await WebAssembly.compileStreaming(fetch('/build/signal.wasm'))
  const node = async (ctx, by) => { await ctx.audioWorklet.addModule('/web/worklet.js'); const n = new AudioWorkletNode(ctx, 'gain', { processorOptions: { module, by } }); await new Promise(ok => n.port.onmessage = ok); return n }
  const amp = async by => {
    const ctx = new OfflineAudioContext(1, RATE, RATE), n = await node(ctx, by), o = new OscillatorNode(ctx, { frequency: 440 }), src = new GainNode(ctx, { gain: 0.8 }); o.connect(src).connect(n).connect(ctx.destination); o.start()
    const d = (await ctx.startRendering()).getChannelData(0).subarray(RATE / 2); return { peak: d.reduce((a, x) => Math.max(a, Math.abs(x)), 0), rms: Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length) }
  }
  const whole = await amp(1), half = await amp(BY)
  // Live, on the real audio clock, for two seconds.
  const ctx = new AudioContext({ sampleRate: RATE }); await ctx.resume(); const n = await node(ctx, BY), o = new OscillatorNode(ctx); o.connect(n).connect(new GainNode(ctx, { gain: 0.001 })).connect(ctx.destination); o.start(); await new Promise(r => setTimeout(r, 2000))
  const live = await new Promise(ok => { n.port.onmessage = e => ok(e.data); n.port.postMessage(0) }); await ctx.close()
  return { whole, half, live }
}
