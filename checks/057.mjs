import { at, sh, must, wasmtime } from '../lib/tools.mjs'
export default async c => {
  // 5000 orders; two in three are paid.
  const rows = Array.from({ length: 5000 }, (_, i) => ({ status: ['paid', 'open', 'paid'][i % 3], amount: (i * 7919) % 10007 - 500 }))
  const input = rows.map((r, i) => `${i},${r.status},${r.amount}\n`).join('')
  const paid = rows.filter(r => r.status === 'paid')
  const want = { count: paid.length, sum: paid.reduce((s, r) => s + r.amount, 0) }
  const r = sh(at('build/wasi-host'), ['pipe', at('build/extract.wasm'), at('build/total.wasm')], { input })
  c.equal('集計が既知の合計と一致', r.code === 0 && JSON.parse(r.text), want)
  const first = must(wasmtime, ['run', 'build/extract.wasm'], { input }).out
  c.equal('2 段目が読んだのは 1 段目の出力の全部', Number(r.err.match(/pipe: (\d+) bytes/)?.[1]), first.length)
  const none = sh(at('build/wasi-host'), ['pipe', at('build/extract.wasm'), at('build/total.wasm')], { input: '' })
  c.equal('入力が空なら 0 件', JSON.parse(none.text), { count: 0, sum: 0 })
  c.measure('メモリを通った量', `${first.length} バイト`)
}
