import { readFileSync } from 'node:fs'
import { at, must, sha, tmp } from '../lib/tools.mjs'
import { check } from '../lib/component.mjs'
export default async c => {
  const dir = tmp(c, '098'), component = 'checker-almide.wasm'
  c.env.component_sha256 = sha(readFileSync(at('build/edge', component)))
  const wit = must('wasm-tools', ['component', 'wit', at('build/edge', component)], { env: { ...process.env, PATH: `${process.env.HOME}/.cargo/bin:${process.env.PATH}` } }).text
  c.ok('部品が公開しているのは、書いた仕様の check', /export atlas:doc\/checker@0\.1\.0;/.test(wit) && /record finding \{\s*(\/\/\/[^\n]*\s*)?line: u32,\s*message: string,/.test(wit) && /check: func\(text: string\) -> list<finding>;/.test(wit), wit)
  c.ok('部品はほかに何も求めない', !/import/.test(wit))
  const src = readFileSync(at('native/edge/component-host/src/main.rs'), 'utf8')
  c.ok('ホストの呼び出し口は仕様から生成している', /bindgen!\(\{ path: "\.\.\/wit", world: "checker-plugin" \}\)/.test(src) && /for Finding \{ line, message \} in found/.test(src))
  const got = check(dir, component, { 'a.md': '# 手順\nサーバを起動する \n\n問題なし\nTODO: 書く\n', 'empty.md': '', 'clean.md': '問題なし\n' })
  c.equal('行番号とメッセージが別々の値で返る', got['a.md'], [[2, '行末に空白があります'], [2, '「サーバ」は「サーバー」と書きます'], [5, 'TODO が残っています']])
  c.equal('指摘がなければ空の一覧', [got['empty.md'], got['clean.md']], [[], []])
}
