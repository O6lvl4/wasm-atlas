import { item } from '../lib/browser.mjs'
export default async c => {
  const { r, page } = await item(c, 27), wait = n => page.waitForFunction(n => window.log.length >= n, n, { timeout: 60000 })
  await page.click('#run'); await page.waitForFunction(() => document.querySelector('progress').value >= 10000); await page.click('#stop'); await wait(1)
  const [a] = await page.evaluate(() => window.log)
  c.ok('集計中に中止ボタンが効いた', a.stopped >= 10000 && a.stopped < r.rows, a)
  await page.click('#run'); await wait(2); const b = (await page.evaluate(() => window.log))[1]
  c.equal('再実行の結果が正解表と一致', b.sums, r.want); c.equal('行数', r.rows, 100000); c.ok('集計中も画面のタイマーが動いていた', b.ticks > 3, b.ticks)
}
