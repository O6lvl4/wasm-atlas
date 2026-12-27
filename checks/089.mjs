import { item } from '../lib/browser.mjs'
export default async c => { const { r } = await item(c, 89)
  // By hand: (12.5 + 13.5 + 16) / 3 = 14, (4 + 5 + 4.5 + 6.5) / 4 = 5.
  c.equal('2環境の平均が手計算と一致', r.rows, [{ env: 'browser', mean: 14, n: 3 }, { env: 'cli', mean: 5, n: 4 }])
  c.ok('Almide が CSV から直接求めた平均とも一致', r.almide_agrees) }
