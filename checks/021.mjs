import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 21)
  c.ok('利得 0.5 で振幅が半分', Math.abs(r.half.peak / r.whole.peak - 0.5) < 1e-3 && Math.abs(r.half.rms / r.whole.rms - 0.5) < 1e-4 && r.whole.peak > 0.79, r)
  c.ok('実時間の連続処理で、処理した数と欠落を記録した', r.live.blocks > 500 && Number.isInteger(r.live.gaps), r.live)
  c.measure('2秒間', `${r.live.blocks} ブロック、欠落 ${r.live.gaps}`)
}
