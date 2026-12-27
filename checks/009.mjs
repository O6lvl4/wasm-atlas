import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 9); c.env.gpu = r.gpu
  c.equal('動かしたのは 1%', r.moved, r.vertices / 100)
  c.equal('全件転送版と全画素が同じ', r.differ, 0)
  c.ok('動かした分だけ画面が変わった', r.changed > 0, r.changed)
  c.equal('GPU のエラーなし', r.errors, [])
  c.measure('転送量（10 回分）', `差分 ${r.partial_bytes} / 全件 ${r.full_bytes} bytes`)
}
