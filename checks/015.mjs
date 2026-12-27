import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 15); c.env.gpu = r.gpu
  for (const s of r.sizes) {
    c.equal(`${s.w}×${s.h} のレイアウトが全画素一致`, s.differ, 0)
    c.ok(`${s.w}×${s.h} のクリック対象が一致`, JSON.stringify(s.clicks_cpu) === JSON.stringify(s.clicks_gpu) && Object.keys(s.clicks_cpu).join() === '9', s.clicks_cpu)
    c.measure(`${s.w}×${s.h} CPU / GPU`, `${s.cpu_ms.toFixed(1)} / ${s.gpu_ms.toFixed(1)} ms`)
  }
  c.equal('GPU のエラーなし', r.errors, [])
}
