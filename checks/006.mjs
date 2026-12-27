import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 6); c.env.gpu = r.gpu
  c.equal('1万頂点を転送した', r.vertices, 10000)
  c.equal('読み戻した座標が元と全部同じ', r.differ, 0)
  c.equal('GPU のエラーなし', r.errors, [])
  c.measure('標本（元 x,y → 読み戻し x,y）', JSON.stringify(r.samples)); c.measure('転送', `${r.upload_ms.toFixed(2)} ms`)
}
