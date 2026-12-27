import { item } from '../lib/browser.mjs'
export default async c => { c.substitute('対応ヘッドセットの代わりに WebXR エミュレーター（IWER の Quest 3）'); const { r } = await item(c, 47)
  c.equal('重ねた2個のうち手前だけが選ばれる', r.over, [2]); c.equal('空振りの2回では何も開かない', r.missed, { opened: [2], misses: 2 }); c.equal('手前を外すと奥が選ばれる', r.alone, [2, 1]) }
