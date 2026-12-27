import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 18); c.env.gpu = r.gpu
  const ids = t => t.map(x => x.label)
  for (let i = 0; i < 3; i++) { c.equal(`画像${i + 1} の上位5候補が CPU 版と同じ`, ids(r.webgpu.tops[i]), ids(r.wasm.tops[i])); c.measure(`画像${i + 1} 上位の確率の差`, Math.max(...r.wasm.tops[i].map((x, j) => Math.abs(x.share - r.webgpu.tops[i][j].share))).toPrecision(2)) }
  for (const [n, k] of [['CPU', 'wasm'], ['WebGPU', 'webgpu']]) { c.ok(`${n} の初回と連続を別に測った`, r[k].first_ms > 0 && r[k].later_ms > 0); c.measure(`${n} 読み込み / 初回 / 連続`, [r[k].load_ms, r[k].first_ms, r[k].later_ms].map(x => x.toFixed(1)).join(' / ') + ' ms') }
}
