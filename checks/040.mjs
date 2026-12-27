import { readFileSync } from 'node:fs'
import { iphone, missing as noPhone } from '../apps/ios/device.mjs'
import { android, missing } from '../apps/android/device.mjs'
import { at, sha, must } from '../lib/tools.mjs'
import { ms } from '../lib/check.mjs'
export default async c => {
  const i = await iphone(c, 40); if (!i) return c.block(noPhone)
  const a = await android(c); if (!a) return c.block(missing)
  // The module inside each package, not the one next to it.
  const here = sha(readFileSync(at('build/app/device.wasm')))
  if (!i.real) c.equal('iOS に入れた .wasm', sha(readFileSync(at('build/ios/Atlas.app/app/device.wasm'))), here)
  c.equal('Android に入れた .wasm', sha(must('unzip', ['-p', at('build/atlas.apk'), 'assets/device.wasm']).out), here)
  i.open('suite.html'); await a.open('suite.html')
  const got = r => r.find(x => x.kind === 'suite' || x.kind === 'error'), x = await i.when(got), y = await a.when(got)
  c.ok('両方で 100 件', x.answers?.length === 100 && y.answers?.length === 100, [x.answers?.length ?? x, y.answers?.length ?? y])
  c.equal('違った件', x.answers.flatMap((v, k) => v === y.answers[k] ? [] : [[k, v, y.answers[k]]]), [])
  c.ok('21 回くり返しても同じ', x.steady && y.steady)
  // Whole-number cases worked out again with BigInt, text by code point, the exact Float operations bit by bit (sin and exp are left to the two devices): the suite itself is not wrong the same way twice.
  const s64 = v => BigInt.asIntN(64, v), text = [...'端末ごとの差を見る👩\u200D👩\u200D👧é']
  const again = k => { const n = BigInt(k)
    if (k % 5 === 0) return String(s64(s64((n + 1n) * 0x5851F42D4C957F2Dn) ^ (s64((n + 3n) * 0x2545F4914F6CDD1Dn) >> 7n)))
    if (k % 5 === 3) { const s = text.slice(k % 7, 9 + k % 5); return `${s.length}:${s.join('').toUpperCase()}` }
    if (k % 5 === 2) { const x = (k * 7919 + 13) % 1000003 / 997, d = new DataView(new ArrayBuffer(8)); d.setFloat64(0, x / 3 - Math.floor(x / 3)); return d.getBigUint64(0).toString(16) }
    let h = 1n; for (let j = 0; j < 1024; j++) h = (h * 16777619n + BigInt((j * j + k * 31) % 256)) % 4294967296n
    return String(h) }
  const cases = [...Array(100).keys()].filter(k => [0, 2, 3, 4].includes(k % 5))
  c.equal('80 件は別の実装とも一致', cases.filter(k => again(k) !== x.answers[k]).map(k => [k, x.answers[k], again(k)]), [])
  c.measure('100 件の実行時間 iOS / Android', `${ms(x.ms)} / ${ms(y.ms)}`); c.measure('モジュールの準備 iOS / Android', `${ms(x.start_ms)} / ${ms(y.start_ms)}`)
  c.env.ios_engine = x.engine; c.env.android_engine = y.engine
  if (!i.real) c.substitute('iPhone の代わりに iOS シミュレーター（この Mac の CPU で動く）'); if (!a.real) c.substitute('Android の端末の代わりに Android TV 16 のエミュレーター（同上）')
}
