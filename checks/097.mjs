import { readFileSync } from 'node:fs'
import createPlugin from '../tools/edge/node_modules/@extism/extism/dist/esm/mod.js'
import { at, sha } from '../lib/tools.mjs'
export default async c => {
  const wasm = readFileSync(at('build/edge/glossary.wasm'))
  c.env.plugin_sha256 = sha(wasm)
  c.env.host = '@extism/extism ' + JSON.parse(readFileSync(at('tools/edge/node_modules/@extism/extism/package.json'))).version
  const dictionary = new Map([['Wasm', '可搬なバイトコード形式'], ['WASI', 'Wasm から OS の機能を呼ぶための標準'], ['Envoy', 'L7 プロキシ']])
  const asked = []
  const plugin = await createPlugin({ wasm: [{ data: wasm }] }, { useWasi: true, functions: { 'extism:host/user': {
    lookup(cp, block) {
      const word = cp.read(block).text()
      asked.push(word)
      const meaning = dictionary.get(word)
      return meaning === undefined ? 0n : cp.store(meaning)
    } } } })
  c.cleanup(() => plugin.close())
  const explain = async text => (await plugin.call('explain', text)).json()
  const hit = w => ({ word: w, found: true, meaning: dictionary.get(w) }), miss = w => ({ word: w, found: false, meaning: '該当なし' })
  c.equal('登録語には説明、未登録語には該当なし', await explain('Wasm Docker WASI Envoy 未登録'), [hit('Wasm'), miss('Docker'), hit('WASI'), hit('Envoy'), miss('未登録')])
  c.equal('アプリの辞書は単語単位で引かれた', asked, ['Wasm', 'Docker', 'WASI', 'Envoy', '未登録'])
  dictionary.set('Docker', 'コンテナの実行環境'); dictionary.delete('Envoy')
  c.equal('アプリ側で辞書を変えると、同じ拡張の答えが変わる', await explain('Docker Envoy'), [hit('Docker'), miss('Envoy')])
  c.ok('辞書の説明は拡張の中に入っていない', ![...dictionary.values(), 'L7 プロキシ'].some(v => wasm.includes(Buffer.from(v))))
}
