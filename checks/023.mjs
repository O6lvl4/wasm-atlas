import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 23)
  for (const x of r.runs) {
    const full = x.total <= x.size
    c.ok(`入力 ${x.block} → 出力 128: 順序が保たれる`, x.in_order && (full ? x.unbroken && x.heard === x.total : true), x)
    c.equal(`入力 ${x.block}: 欠落の数が合う`, x.dropped, x.total - x.heard)
    c.measure(`入力 ${x.block}、容量 ${x.size}`, `欠落 ${x.dropped}、最長の遅延 ${x.longest_delay} サンプル`)
  }
  c.ok('あふれる条件では欠落を数えている', r.runs.at(-1).dropped === 6000 - 2048, r.runs.at(-1).dropped)
}
