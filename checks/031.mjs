import { recorder, engine, open, recorded } from '../apps/tv/record.mjs'
export default async c => {
  let want = 1n; for (let i = 0; i < 1000000; i++) want = (want * 48271n + 11n) % 2147483647n
  const said = r => r.result === null ? r.reason : r.result
  const sound = r => r.result === Number(want) && r.ms > 0 || r.result === null && /WebAssembly がありません|足りない機能|取得できません|Error/.test(r.reason ?? '')
  // Real TVs, if somebody has opened the page on them (node scripts/devices.mjs serve).
  const real = recorded(31).map(d => ({ name: d.name, ...d.reports.at(-1) })), year = n => /(20\d\d)/.exec(n)?.[1]
  for (const r of real) { c.ok(`${r.name}: 結果か理由`, sound(r), said(r)); if (r.ms) c.measure(r.name, `${r.ms.toFixed(1)} ms`) }
  if (new Set(real.map(r => year(r.name)).filter(Boolean)).size >= 2) return
  const s = await recorder(); c.cleanup(s.close)
  const old = [63, 87].map(engine)
  if (!old.every(e => e.there)) return c.block('異なる年式の TV 2 台。代わりの古い Chromium も手元にない（node scripts/devices.mjs engines）')
  for (const e of old) open(c, e, `${s.base}/probe.html?item=31&record=${encodeURIComponent(e.tv)}`)
  for (const e of old) {
    const { data } = await s.when(r => r.find(x => x.name === e.tv), 90000)
    c.ok(`${e.tv}: 結果か理由が名前とともに残る`, sound(data) && data.name === e.tv && data.engine.includes(`/${e.major}.`), said(data))
    if (data.ms) c.measure(`${e.tv}: 読み込み / 100 万回`, `${data.start_ms.toFixed(1)} / ${data.ms.toFixed(1)} ms`)
    // Which way each one goes is known: Chromium got the last feature the module needs in version 75.
    c.equal(`${e.tv}: 動くかどうかが版どおり`, data.result !== null, e.major >= 75)
  }
  c.substitute('年式の違う TV 2 台の代わりに、同じエンジンの版の Chromium 63 と 87（この Mac）')
}
