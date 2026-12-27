import { containerd } from '../infra/containerd.mjs'
import { statSync } from 'node:fs'
import { at } from '../lib/tools.mjs'
const kb = n => `${(n / 1000).toFixed(1)} kB`
export default async c => {
  const d = await containerd(c)
  const usual = d.fromDocker('atlas-echo:1'), layer = d.fromWasm(at('build/echoargs.wasm'), 'atlas-echoargs')
  const args = ['hello', 'two  words', '日本語']
  const a = d.run('wasmtime', usual, ['/wasm/echoargs.wasm', ...args]), b = d.run('wasmtime', layer, ['atlas-echoargs.wasm', ...args], { wasm: true })
  c.equal('通常イメージ版の出力', [a.text, a.code], [args.join(' ') + '\n', 0])
  c.equal('Wasm レイヤー版の出力が同じ', [b.text, b.code], [a.text, a.code])
  const la = d.manifest(usual).layers, lb = d.manifest(layer).layers
  c.equal('Wasm レイヤー版はモジュールだけの 1 層', lb.map(l => [l.mediaType, l.size]), [['application/wasm', statSync(at('build/echoargs.wasm')).size]])
  const sum = ls => ls.reduce((s, l) => s + l.size, 0)
  c.ok('容量差を出せる', sum(la) > sum(lb), { 通常: la.map(l => l.size), Wasm層: lb.map(l => l.size), 差: sum(la) - sum(lb) })
  c.measure('通常イメージの層', la.map(l => kb(l.size)).join(' + '))
  c.measure('Wasm レイヤー', lb.map(l => kb(l.size)).join(' + '))
  c.measure('差', kb(sum(la) - sum(lb)))
}
