// A square crossing the frame: its corners are known for every frame number.
export const W = 320, H = 180, SIDE = 48, square = i => ({ x: 8 + i * 8, y: 20 + i * 3 })
export async function pick() {
  const seen = []
  for (const codec of ['avc1.42001f', 'vp8', 'vp09.00.10.08', 'av01.0.04M.08', 'hvc1.1.6.L93.B0']) seen.push({ codec, ok: !!(await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 2e6, framerate: 30 }).catch(() => ({}))).supported && !!(await VideoDecoder.isConfigSupported({ codec }).catch(() => ({}))).supported })
  return seen
}
export async function encode(codec, frames) {
  const chunks = []; let config, bad; const e = new VideoEncoder({ output: (c, m) => { config = m?.decoderConfig ?? config; chunks.push(c) }, error: x => bad = x })
  e.configure({ codec, width: W, height: H, bitrate: 4e6, framerate: 30, latencyMode: 'realtime' })
  for (const f of frames) { e.encode(f.frame, { keyFrame: f.i === 0 }); f.frame.close() } await e.flush(); e.close(); if (bad) throw bad
  return { chunks, config }
}
export async function decode({ chunks, config }, each) {
  let bad; const jobs = [], d = new VideoDecoder({ output: f => jobs.push(each(f)), error: x => bad = x }); d.configure(config); for (const c of chunks) d.decode(c); await d.flush(); d.close(); if (bad) throw bad; return Promise.all(jobs)
}
export async function rgba(f) { const c = new OffscreenCanvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(f, 0, 0); return x.getImageData(0, 0, W, H).data }
export const drawn = (n, paint) => Array.from({ length: n }, (_, i) => { const c = new OffscreenCanvas(W, H), x = c.getContext('2d'); paint(x, i); return { i, frame: new VideoFrame(c, { timestamp: Math.round(i * 1e6 / 30) }) } })
