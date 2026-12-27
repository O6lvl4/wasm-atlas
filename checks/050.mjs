import { item } from '../lib/browser.mjs'
export default async c => { c.substitute('ハンド対応機の代わりに WebXR エミュレーター（IWER の Quest 3 の手）'); const { r } = await item(c, 50)
  c.equal('開いた手の追跡が切れても、つかんだことにならない', [r.open_lost.grabs, r.open_lost.closed, r.open_lost.tracked], [10, false, false])
  c.equal('10回のつまむ・離すが、ちょうど10回ずつ', [r.ten.grabs, r.ten.releases], [10, 10]); c.ok('つかんだ部品が手と動く', r.held === 1 && r.moved.x - r.a.x > 0.15, r); c.ok('追跡が途切れると止まる', !r.tracked && Math.abs(r.lost.x - r.moved.x) < 1e-6, r.lost) }
