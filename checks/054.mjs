import { containerd } from '../infra/containerd.mjs'
import { at } from '../lib/tools.mjs'
// arguments, stdout, stderr, exit code, worked out by hand
const cases = [
  [['1', '2', '3'], 'count=3 sum=6 min=1 max=3\n', '', 0],
  [['0'], 'count=1 sum=0 min=0 max=0\n', '', 0],
  [['-1', '1'], 'count=2 sum=0 min=-1 max=1\n', '', 0],
  [['10', '-20'], 'count=2 sum=-10 min=-20 max=10\n', '', 3],
  [['-7'], 'count=1 sum=-7 min=-7 max=-7\n', '', 3],
  [[], '', 'tally: no numbers\n', 1],
  [['x'], '', 'tally: not an integer: x\n', 2],
  [['5', '日本'], '', 'tally: not an integer: 日本\n', 2],
  [['4611686018427387904', '4611686018427387903'], 'count=2 sum=9223372036854775807 min=4611686018427387903 max=4611686018427387904\n', '', 0],
  [['9', '8', '7', '6', '5', '4', '3', '2', '1'], 'count=9 sum=45 min=1 max=9\n', '', 0],
]
export default async c => {
  const d = await containerd(c)
  const ref = d.fromWasm(at('build/tally-plain.wasm'), 'atlas-tally')
  const digest = d.manifest(ref).digest
  for (const [args, out, err, code] of cases)
    for (const shim of ['wasmtime', 'wasmedge']) {
      const r = d.run(shim, ref, ['atlas-tally.wasm', ...args], { wasm: true })
      c.equal(`${shim}: tally ${args.join(' ')}`, [r.text, r.err, r.code], [out, err, code])
    }
  c.equal('どちらも同じイメージ', d.manifest(ref).digest, digest)
  // The two shims are really two engines: only one of them takes a module with tail calls.
  const tail = d.fromWasm(at('build/tally.wasm'), 'atlas-tail')
  const t = ['wasmtime', 'wasmedge'].map(s => d.run(s, tail, ['atlas-tail.wasm', '1'], { wasm: true }))
  c.ok('エンジンが別であること（末尾呼び出しを含む版は Wasmtime だけが動かす）', t[0].code === 0 && t[1].code !== 0 && /Tail Call/.test(t[1].err + t[1].text), (t[1].err + t[1].text).trim().split('\n')[0])
  c.measure('イメージ', digest)
}
