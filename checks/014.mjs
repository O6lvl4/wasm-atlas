import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 14)
  for (const v of r.views) { c.ok(`${v.scale} 倍で、描かれた輪郭の誤差が 1px 以内`, v.worst_px <= 1 && v.columns > 60 * v.scale, v); c.measure(`${v.scale} 倍`, `${v.pieces} 分割、画素 ${v.worst_px.toFixed(2)}px、メッシュ ${v.mesh_px.toFixed(3)}px`) }
}
