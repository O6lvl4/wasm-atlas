import * as g from '/build/graphics.js'
import { W, H, pick, encode, decode, rgba } from '/web/video.js'
// The kernel paints every frame: a 32-dot bar whose lit cell is the frame number.
export default async ({ canvas }) => {
  await g.init(); const codecs = await pick(), codec = codecs.find(c => c.ok).codec
  const frames = Array.from({ length: 30 }, (_, i) => ({ i, frame: new VideoFrame(g.box_frame(W, H, i * 10, 60, 10, 60, 0x102030, 0xffffff), { format: 'RGBA', codedWidth: W, codedHeight: H, timestamp: Math.round(i * 1e6 / 30) }) }))
  const v = await encode(codec, frames), got = await decode(v, async f => { const ts = f.timestamp, p = await rgba(f); f.close(); let best = 0, at = -1; for (let i = 0; i < 30; i++) { const l = p[(90 * W + i * 10 + 5) * 4]; if (l > best) { best = l; at = i } } return { ts, cell: at } })
  canvas(W, H).getContext('2d').fillText(codec, 10, 20)
  return { codecs, codec, chunks: v.chunks.length, bytes: v.chunks.reduce((a, c) => a + c.byteLength, 0), got }
}
