import { item } from '../lib/browser.mjs'
export default async c => { c.substitute('AR 対応端末の代わりに WebXR エミュレーターと合成の部屋（IWER SEM）'); const { r } = await item(c, 48)
  c.ok('床を検出していないときは確定できない', r.before.floor === null && r.before.placed === 0 && r.before.refused === 1, r.before); c.ok('検出した床の位置に置ける', r.first.length === 1 && JSON.stringify(r.first[0].at) === JSON.stringify(r.seen) && Math.abs(r.seen.y) < 0.05, r.first); c.equal('2回押しても1台だけで、最初の位置のまま', r.after, r.first) }
