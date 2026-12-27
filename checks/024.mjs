import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 24)
  c.ok('対応コーデックを照会した', r.codecs.length === 5 && r.codecs.some(x => x.ok), r.codecs)
  c.equal('30枚が復号された', r.got.length, 30)
  c.ok('時刻順に並んでいる', r.got.every((x, i) => i === 0 || x.ts > r.got[i - 1].ts), r.got.map(x => x.ts))
  c.equal('各フレームの絵も順番どおり', r.got.map(x => x.cell), Array.from({ length: 30 }, (_, i) => i))
  c.measure('コーデック', `${r.codec}、${r.bytes} bytes`)
}
