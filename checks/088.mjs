import { item } from '../lib/browser.mjs'
export default async c => { const { r } = await item(c, 88); c.equal('99 ms と 100 ms で判定が切り替わる', r.edge, [0, 1]); c.equal('境界を動かすと切り替わる場所も動く', r.moved, [1, 0]); c.equal('表の行にも使える', r.slow, [3, 4, 6, 8, 10]); c.ok('Wasm 関数が呼ばれている', r.calls >= 14, r.calls) }
