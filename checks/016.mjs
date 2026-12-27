import { item } from '../lib/browser.mjs'
export default async c => {
  const { page, context, server } = await item(c, 16)
  await context.setOffline(true); server.close(); server.closeAllConnections()
  const r = await page.evaluate(() => window.offline())
  c.equal('ネットワークに届かない', r.reach, false)
  c.equal('見本10枚を正しく分類', r.answers.map(a => a.guess), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  c.measure('モデル', `MNIST-12、${r.bytes} bytes`); c.measure('1枚', `${r.answers[5].ms.toFixed(2)} ms`)
}
