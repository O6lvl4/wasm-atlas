import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 12)
  c.ok('再生した2枚で、文字の基準線と枠の位置が同じ', r.same_positions && r.commands > 10, r.commands)
  c.equal('2枚の画素も同じ', r.differ, 0)
  c.ok('枠が命令どおりの位置にある', r.frames)
  c.ok('文字が命令の基準線に乗っている', r.baselines.every(b => b.above && !b.below), r.baselines)
}
