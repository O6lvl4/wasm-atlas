import { at, sh, tmp } from '../lib/tools.mjs'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
export default async c => {
  const dir = tmp(c, '056')
  mkdirSync(`${dir}/given`); mkdirSync(`${dir}/made`)
  writeFileSync(`${dir}/given/input.txt`, 'one line\n二行目 two\n')
  writeFileSync(`${dir}/secret.txt`, 'not granted')
  const guest = (...a) => sh(at('build/wasi-host'), ['fs', `${dir}/given`, `${dir}/made`, at('build/fsgate.wasm'), ...a])
  const copy = guest('copy', '/in/input.txt', '/out/output.txt')
  c.equal('入力を読んで出力に保存できる', [copy.code, existsSync(`${dir}/made/output.txt`) && readFileSync(`${dir}/made/output.txt`, 'utf8')], [0, 'ONE LINE\n二行目 TWO\n'])
  const over = guest('write', '/in/input.txt', 'changed')
  c.ok('入力の上書きは拒否される', over.code === 1 && /not permitted|read-only/i.test(over.err), over.err.trim())
  c.equal('入力は元のまま', readFileSync(`${dir}/given/input.txt`, 'utf8'), 'one line\n二行目 two\n')
  c.ok('入力側に新しいファイルも作れない', guest('write', '/in/new.txt', 'x').code === 1 && !existsSync(`${dir}/given/new.txt`))
  c.equal('同じ書き込みは出力側なら通る', [guest('write', '/out/output.txt', 'changed').code, readFileSync(`${dir}/made/output.txt`, 'utf8')], [0, 'changed'])
  c.ok('公開していないファイルには .. でも届かない', guest('copy', '/in/../secret.txt', '/out/leak.txt').code === 1 && !existsSync(`${dir}/made/leak.txt`))
}
