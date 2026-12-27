import { item } from '../lib/browser.mjs'
export default async c => {
  const { r, page, context, server } = await item(c, 86); await context.setOffline(true); server.close(); server.closeAllConnections(); const o = await page.evaluate(() => window.offline())
  c.equal('通信が切れている', o.reach, false); c.equal('10件入っている', o.all, 10); c.equal('失敗した3件だけを抽出', o.failed.map(x => x.id), [3, 6, 9]); c.ok('DB を使わず Almide で抜き出した3件と同じ', o.as_almide_finds); c.measure('SQLite', r.version)
}
