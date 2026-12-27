import { item } from '../lib/browser.mjs'
export default async c => {
  const { r, page } = await item(c, 29); await page.reload(); await page.waitForFunction(() => window.result !== undefined); const s = await page.evaluate(() => window.result)
  c.ok('初回は索引を作り、検索結果が正しい', r.built && r.right, r.counts); c.equal('再読込では作り直さない', s.built, false); c.ok('同じ検索結果', s.hits === r.hits && s.right, s.counts)
  c.measure('索引', `${r.bytes} bytes`); c.measure('作成 / 再読込', `${r.ms.toFixed(1)} / ${s.ms.toFixed(1)} ms`)
}
