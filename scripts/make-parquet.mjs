// fixtures/runs.parquet for item 90: ten runs of a1 (two failed), five of b2.
import { writeFileSync } from 'node:fs'
import { chrome } from '../lib/browser.mjs'
const c = { env: {}, f: [], cleanup(f) { this.f.push(f) } }, { browser, base } = await chrome(c), p = await browser.newPage(); await p.goto(`${base}/web/item.html?id=89`); await p.waitForFunction(() => window.result)
const b = await p.evaluate(async () => { const { duck } = await import('/web/duck.js'), { db, c } = await duck(); await c.query("COPY (SELECT i AS run, CASE WHEN i <= 10 THEN 'a1' ELSE 'b2' END AS module, i IN (4, 9) AS failed FROM range(1, 16) t(i)) TO 'o.parquet' (FORMAT parquet)"); return [...await db.copyFileToBuffer('o.parquet')] })
writeFileSync(new URL('../fixtures/runs.parquet', import.meta.url), Buffer.from(b)); console.log(b.length, 'bytes'); for (const f of c.f.reverse()) await f()
