import { readFileSync } from 'node:fs'
import createPlugin from '../tools/edge/node_modules/@extism/extism/dist/esm/mod.js'
import { at, sha } from '../lib/tools.mjs'
export default async c => {
  const wasm = readFileSync(at('build/edge/headings.wasm'))
  c.env.plugin_sha256 = sha(wasm)
  c.env.host = '@extism/extism ' + JSON.parse(readFileSync(at('tools/edge/node_modules/@extism/extism/package.json'))).version
  const plugin = await createPlugin({ wasm: [{ data: wasm }] }, { useWasi: true }) // the runtime writes a panic's text through WASI
  c.cleanup(() => plugin.close())
  const headings = async doc => (await plugin.call('headings', doc)).json()
  const doc = `# 導入 — Wasm とは\n\n本文です。# は行の途中なので見出しではありません。\n\n## 使い方\n\n- 箇条書き\n- もう 1 つ\n\n### 注意 ###\n\n終わりの段落。\n`
  c.equal('3 つの見出しだけが元の順番で返る', await headings(doc), [{ level: 1, text: '導入 — Wasm とは' }, { level: 2, text: '使い方' }, { level: 3, text: '注意' }])
  c.equal('コードブロックの中の # は見出しにしない', await headings('```sh\n# コメント\n```\n# 本物\n~~~\n## これも違う\n~~~\n'), [{ level: 1, text: '本物' }])
  c.equal('下線の見出し、7 個の #、空白のない #、C# で終わる見出し', await headings('題名\n===\n\n節\n---\n\n#######  七つ\n#タグ\n# C#\n\n---\n'),
    [{ level: 1, text: '題名' }, { level: 2, text: '節' }, { level: 1, text: 'C#' }])
  // Every length of input around the 8-byte words the plugin reads and writes.
  const bad = []
  for (let n = 0; n < 40; n++) { const t = 'x'.repeat(n) + '語'; const got = await headings('# ' + t); if (got.length !== 1 || got[0].text !== t) bad.push([n, got]) }
  c.equal('入力の長さが 8 の倍数でなくても欠けない', bad, [])
  c.equal('空の文書は空の一覧', await headings(''), [])
}
