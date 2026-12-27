import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 8); c.env.gpu = r.gpu
  c.equal('1万本の線', r.lines, 10000)
  for (const v of r.views) c.ok(`カメラ (${v.cam.x}, ${v.cam.y}) ×${v.cam.zoom} で基準点が計算した座標を通る`, v.nearest && v.nearest.d <= 1.5 && v.starts_there && v.lit > 1000, v)
  c.equal('GPU のエラーなし', r.errors, [])
  c.measure('描画', r.views.map(v => `${v.ms.toFixed(2)} ms`).join(' / '))
}
