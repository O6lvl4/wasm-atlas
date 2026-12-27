import { must, sha, wasmtime, tmp } from '../lib/tools.mjs'
import { median, ms } from '../lib/check.mjs'
export default async c => {
  const dir = tmp(c, '005')
  const cases = [[1, 1, 1], [17, 13, 1], [320, 200, 1], [101, 77, 5]]
  for (const [name, target] of [['cranelift', null], ['pulley', 'pulley64']])
    must(wasmtime, ['compile', ...(target ? ['--target', target] : []), 'build/blend.wasm', '-o', `${dir}/${name}.cwasm`])
  const run = (name, a) => must(wasmtime, ['run', ...(name === 'pulley' ? ['--target', 'pulley64'] : []), '--allow-precompiled', `${dir}/${name}.cwasm`, ...a.map(String)])
  for (const a of cases) c.equal(`${a.join('×')} の結果が一致`, sha(run('pulley', a).out), sha(run('cranelift', a).out))
  const time = (name, a, n) => median(Array.from({ length: n }, () => run(name, a).ms))
  for (const name of ['cranelift', 'pulley']) {
    const boot = time(name, [1, 1, 1], 15), work = time(name, [640, 400, 10], 5)
    c.measure(`${name} 起動 / 640×400 を10回`, `${ms(boot)} / ${ms(work - boot)}`)
  }
}
