import '/web/worklet-shim.js'
import * as s from '/build/signal.js'
const u8 = f => new Uint8Array(f.buffer, f.byteOffset, f.byteLength), f32 = b => new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4)
class Gain extends AudioWorkletProcessor {
  constructor(o) { super(); this.by = o.processorOptions.by; this.blocks = 0; this.gaps = 0; this.next = null; s.init(o.processorOptions.module).then(() => this.port.postMessage('ready')); this.port.onmessage = () => this.port.postMessage({ blocks: this.blocks, gaps: this.gaps }) }
  process([input], [output]) {
    if (!this.up) { try { s.ring(1); this.up = true } catch { return true } }
    // The frame counter jumps when the thread missed blocks.
    if (this.next !== null && currentFrame !== this.next) this.gaps += (currentFrame - this.next) / 128
    this.next = currentFrame + 128; this.blocks++
    input.forEach((ch, i) => output[i].set(f32(s.gain(u8(ch), this.by)))); return true
  }
}
class Ring extends AudioWorkletProcessor {
  constructor(o) { super(); this.port.onmessage = e => { if (e.data === 'stats') this.port.postMessage({ ...this.r, data: undefined, max: this.max }); else this.r = s.put(this.r, u8(e.data)) }; this.max = 0; s.init(o.processorOptions.module).then(() => { this.r = s.ring(o.processorOptions.size); this.port.postMessage('ready') }) }
  process(_, [output]) { if (this.r?.written) { this.max = Math.max(this.max, this.r.written - this.r.read); const t = s.take(this.r, 128); this.r = t.ring; output[0].set(f32(t.block)) } return true }
}
registerProcessor('gain', Gain); registerProcessor('ring', Ring)
