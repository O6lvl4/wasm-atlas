import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 4)
  c.ok('共有メモリを使える環境で動いている', r.shared)
  c.ok('1・2・4 ワーカーの画素が一致', new Set(r.runs.map(x => x.digest)).size === 1, r.runs.map(x => x.digest))
  c.ok('どのワーカーも行を受け持った', r.runs.every(x => x.rows.every(n => n > 0) && x.rows.reduce((a, b) => a + b) === 640), r.runs.map(x => x.rows))
  for (const x of r.runs) c.measure(`${x.workers} ワーカー`, `${x.frame_ms.toFixed(1)} ms/フレーム`)
  c.ok('4 ワーカーが 1 ワーカーより速い', r.runs[2].frame_ms < r.runs[0].frame_ms)
}
