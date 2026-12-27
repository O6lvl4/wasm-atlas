import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 13); c.env.gl = r.renderer
  c.ok('立方体が描かれている', r.lit > 5000 && r.gl_error === 0, r.lit)
  c.ok('途中では頂点が動いている', r.moved_on_the_way_px > 50, r.moved_on_the_way_px)
  c.ok('一周後、GPU が投影した全頂点が最初の位置に戻る', r.back_at_start_px < 0.01, r.back_at_start_px)
}
