import { item } from '../lib/browser.mjs'
import { median } from '../lib/check.mjs'
export default async c => {
  const { r } = await item(c, 25)
  c.equal('30フレームを処理', r.frames.length, 30)
  c.ok('輪郭が参照実装と全画素一致', r.frames.every(f => f.differ === 0), r.frames.filter(f => f.differ).length)
  c.ok('輪郭が、描いた四角の辺から 2px 以内', r.frames.every(f => f.off <= 2), Math.max(...r.frames.map(f => f.off)))
  c.measure('フィルタ', `${median(r.frames.map(f => f.filter_ms)).toFixed(2)} ms/フレーム`); c.measure('取り出しから書き戻しまで', `${median(r.frames.map(f => f.whole_ms)).toFixed(2)} ms/フレーム`)
}
