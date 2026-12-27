import { readFileSync, statSync } from 'node:fs'
import { at, sha, tmp } from '../lib/tools.mjs'
import { check, host } from '../lib/component.mjs'
const blank = '行末に空白があります', tab = 'タブが使われています', todo = 'TODO が残っています', server = '「サーバ」は「サーバー」と書きます'
const wide = ch => `全角の英数字「${ch}」があります`, long = n => `1 行が 60 文字を超えています（${n} 文字）`
// Ten documents and what the rules say about them, written by hand.
const cases = {
  '01.md': ['問題のない文書\n2 行目\n', []],
  '02.md': ['', []],
  '03.md': ['行末に半角 \n行末に全角　\nなし\n', [[1, blank], [2, blank]]],
  '04.md': ['\t字下げ\n途中\tのタブ\n末尾\t', [[1, tab], [2, tab], [3, blank], [3, tab]]],
  '05.md': ['TODO: あとで\ntodo は対象外\n', [[1, todo]]],
  '06.md': ['Ｗａｓｍ と WASI\n第２章\n', [[1, wide('Ｗ')], [2, wide('２')]]],
  '07.md': ['サーバー\nサーバ\nサーバーとサーバの両方\n', [[2, server], [3, server]]],
  '08.md': ['あ'.repeat(60) + '\n' + 'い'.repeat(61) + '\n' + 'x'.repeat(75), [[2, long(61)], [3, long(75)]]],
  '09.md': ['CRLF の文書\r\n2 行目\r\n', [[1, blank], [2, blank]]],
  '10.md': ['😀 𠮷野家 TODO Ａ サーバ\t\n\n\n' + '𠮷'.repeat(61) + ' \n', [[1, blank], [1, tab], [1, todo], [1, wide('Ａ')], [1, server], [4, blank], [4, long(62)]]],
}
export default async c => {
  const dir = tmp(c, '099'), docs = Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, v[0]]))
  const want = Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, v[1]]))
  const hash = () => [sha(readFileSync(host)), statSync(host).mtimeMs], before = hash()
  c.env.host_sha256 = before[0]
  c.equal('共通の文書は 10 件', Object.keys(docs).length, 10)
  const got = {}
  for (const [language, file] of [['Rust', 'checker-rust.wasm'], ['Go', 'checker-go.wasm'], ['Almide', 'checker-almide.wasm']]) {
    c.env[`${language}_sha256`] = sha(readFileSync(at('build/edge', file)))
    got[language] = check(dir, file, docs)
    c.equal(`${language} の実装が 10 文書すべてで正解と一致`, got[language], want)
  }
  c.equal('Rust と Go の指摘一覧が同じ', got.Go, got.Rust)
  c.equal('ホストは同じ実行ファイルのまま（再ビルドしていない）', hash(), before)
  c.measure('部品の大きさ Rust / Go / Almide', ['rust', 'go', 'almide'].map(l => `${Math.round(statSync(at(`build/edge/checker-${l}.wasm`)).size / 1024)} KB`).join(' / '))
}
