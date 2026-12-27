import { chromium } from 'playwright-core'
import { serve } from '../lib/browser.mjs'
import { tmp, sha } from '../lib/tools.mjs'
export default async c => {
  const dir = tmp(c, '087'), server = await serve(); c.cleanup(() => server.close()); const url = `http://127.0.0.1:${server.address().port}/web/item.html?id=87`
  // One profile on disk. The tab is reopened, then the whole browser.
  const open = () => chromium.launchPersistentContext(dir, { channel: 'chrome', headless: true })
  const visit = async x => { const p = await x.newPage(); await p.goto(url); await p.waitForFunction(() => window.result !== undefined); const r = await p.evaluate(() => window.result); await p.close(); if (r.error) throw new Error(r.error); return r }
  let x = await open(); const a = await visit(x), b = await visit(x); await x.close(); x = await open(); const d = await visit(x); await x.close()
  c.equal('最初は空だった', a.had, false); c.equal('開き直したタブで保存済みの10件を復元', [b.had, b.rows.length], [true, 10]); c.equal('復元した所要時間の列', d.rows.map(x => x.ms), [40, 99, 100, 250, 12, 101, 98, 500, 77, 100]); c.ok('復元した内容の照合値が、保存した記録と一致（Almide）', [a, b, d].every(x => x.digest === x.saved) && d.digest === sha(d.rows.map(x => [x.id, x.name, x.state, x.ms].join('\t')).join('\n'))); c.ok('内容が同じ', JSON.stringify(b.rows) === JSON.stringify(a.rows)); c.ok('ブラウザを再起動しても残る', d.had && JSON.stringify(d.rows) === JSON.stringify(a.rows))
}
