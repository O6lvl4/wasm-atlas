import { item } from '../lib/browser.mjs'
import { median } from '../lib/check.mjs'
export default async c => { c.substitute('実測 1m の目印と AR 端末の代わりに合成の部屋（IWER SEM）。実機のセンサー誤差は含まない'); const { r } = await item(c, 49), e = r.got.map(x => Math.abs(x.metres - 1)); c.equal('5回測った', e.length, 5); c.ok('絶対誤差の中央値が 5cm 以内', median(e) <= 0.05, r.got.map(x => x.metres)); c.measure('誤差の中央値', `${(median(e) * 100).toFixed(2)} cm`) }
