import { statSync } from 'node:fs'
import { must, sha, wasmtime, tmp } from '../lib/tools.mjs'
import { median, ms } from '../lib/check.mjs'
export default async c => {
  const dir = tmp(c, '002'), src = 'build/blend.wasm', aot = `${dir}/blend.cwasm`
  const made = must(wasmtime, ['compile', src, '-o', aot])
  const jit = [], pre = []
  let a, b
  for (let i = 0; i < 15; i++) { a = must(wasmtime, ['run', src]); b = must(wasmtime, ['run', '--allow-precompiled', aot]); jit.push(a.ms); pre.push(b.ms) }
  c.equal('通常版と同じ出力', sha(b.out), sha(a.out))
  c.ok('起動から終了までが通常版より短い', median(pre) < median(jit), { 通常: median(jit), 事前: median(pre) })
  c.measure('通常版', ms(median(jit))); c.measure('事前コンパイル版', ms(median(pre))); c.measure('コンパイル', ms(made.ms))
  c.measure('容量', `${statSync(src).size} → ${statSync(aot).size} bytes`)
}
