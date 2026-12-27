import { readFileSync, writeFileSync } from 'node:fs'
import { at, must, sha, sh, tmp } from '../lib/tools.mjs'
import { check, host } from '../lib/component.mjs'
export default async c => {
  const dir = tmp(c, '100'), env = { ...process.env, PATH: `${process.env.HOME}/.cargo/bin:${process.env.PATH}` }
  const wit = f => must('wasm-tools', ['component', 'wit', at('build/edge', f)], { env }).text
  c.env.composed_sha256 = sha(readFileSync(at('build/edge/checker-composed.wasm')))
  c.ok('合成前の検査部品は、正規化の部品を必要としている', /import atlas:doc\/normalizer@0\.1\.0;/.test(wit('checker-open.wasm')))
  c.ok('合成した部品は 1 ファイルで、ほかの部品も WASI も必要としない', !/import/.test(wit('checker-composed.wasm')) && /export atlas:doc\/checker@0\.1\.0;/.test(wit('checker-composed.wasm')))
  const lines = ['# サーバの手順', '本文', '', 'TODO: 追記', '末尾の空白 ', '終わり'], lf = lines.join('\n') + '\n'
  const docs = { 'lf.md': lf, 'crlf.md': lines.join('\r\n') + '\r\n' }
  const want = [[1, '「サーバ」は「サーバー」と書きます'], [4, 'TODO が残っています'], [5, '行末に空白があります']]
  // One call of `check` per document: the host knows no other function.
  const got = check(dir, 'checker-composed.wasm', docs)
  c.equal('LF と CRLF の文書に同じ検査結果が返る', got, { 'lf.md': want, 'crlf.md': want })
  c.equal('CR だけの文書と BOM つきの文書も同じ', check(dir, 'checker-composed.wasm', { 'cr.md': lines.join('\r'), 'bom.md': '\ufeff' + lf }), { 'cr.md': want, 'bom.md': want })
  const alone = check(dir, 'checker-almide.wasm', docs)
  c.ok('正規化の部品がなければ、2 文書の結果は違う', JSON.stringify(alone['lf.md']) !== JSON.stringify(alone['crlf.md']), { lf: alone['lf.md'].length, crlf: alone['crlf.md'].length })
  writeFileSync(`${dir}/x.md`, lf)
  const open = sh(host, [at('build/edge/checker-open.wasm'), `${dir}/x.md`])
  c.ok('合成前の検査部品だけでは動かない', open.code !== 0 && /normalizer/.test(open.err), open.err.trim().split('\n').slice(0, 4).join(' '))
}
