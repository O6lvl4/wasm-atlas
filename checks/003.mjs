import { readFileSync } from 'node:fs'
import * as g from '../build/graphics.js'
import { at } from '../lib/tools.mjs'
import { median, ms } from '../lib/check.mjs'
export default async c => {
  await g.init(readFileSync(at('build/graphics.wasm')))
  const { instance: { exports: x } } = await WebAssembly.instantiate(readFileSync(at('build/simd.wasm')))
  const text = readFileSync(at('native/simd/src/lib.rs'), 'utf8')
  c.ok('v128 の命令を使っている', text.includes('u8x16_add_sat'))
  const max = 4099 * 1024, p = x.alloc(max)
  const mem = () => new Uint8Array(x.memory.buffer, p, max)
  const fill = n => { const m = mem(); for (let i = 0; i < n; i++) m[i] = (i * 31 + (i >> 8)) & 255 }
  const bad = []
  for (const w of [1, 7, 15, 16, 17, 31, 33, 100, 641, 1023]) for (const by of [0, 1, 40, 200, 255]) {
    const n = w * 9
    fill(n); const want = g.brighten(mem().slice(0, n), by) // Almide's plain loop
    fill(n); x.brighten_simd(p, n, by); if (Buffer.compare(want, mem().slice(0, n))) bad.push([w, by])
  }
  c.equal('幅が16の倍数でない画像も含めて全画素が一致', bad, [])
  const time = f => { const t = []; for (let i = 0; i < 40; i++) { fill(1024); const a = performance.now(); f(p, max, 40); t.push(performance.now() - a) } return median(t) }
  fill(max); const input = mem().slice(), a = performance.now(); g.brighten(input, 40); const almide = performance.now() - a
  const s = time(x.brighten_scalar), v = time(x.brighten_simd)
  c.ok('SIMD 版のほうが速い', v < s, { 逐次: s, SIMD: v })
  c.measure('同じ画像を Almide の逐次版で', ms(almide)); c.measure('4099×1024 逐次 / SIMD', `${ms(s)} / ${ms(v)}（${(s / v).toFixed(1)} 倍）`)
}
