import { copyFileSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { start, sha, tmp, at, until } from '../lib/tools.mjs'
export default async c => {
  const host = at('build/tools/atlas-converter'), dir = tmp(c, '044'), modules = `${dir}/modules`, before = sha(readFileSync(host))
  mkdirSync(modules); writeFileSync(`${dir}/in.csv`, '名前,数,メモ\nねじ,10,a|b\nばね,-3,"x\n')
  const want = { json: '[{"名前":"ねじ","数":10,"メモ":"a|b"},{"名前":"ばね","数":-3,"メモ":"\\"x"}]\n', table: '| 名前 | 数 | メモ |\n| --- | --- | --- |\n| ねじ | 10 | a\\|b |\n| ばね | -3 | "x |\n' }
  // The app starts with one module; the second is put in the folder while it runs, the third is not Wasm at all.
  copyFileSync(at('build/conv_json.wasm'), `${modules}/json.wasm`)
  const p = start(host, [modules, `${dir}/in.csv`, '--check', '3']); c.cleanup(() => p.kill('SIGKILL'))
  let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d)
  let code = null; p.on('exit', x => code = x)
  const shown = () => Object.fromEntries(out.trim().split('\n').filter(Boolean).map(l => { const [n, h] = l.split('\t'); return [n, Buffer.from(h ?? '', 'hex').toString()] }))
  await until(() => shown().json !== undefined || code !== null, 60000)
  c.equal('1 つめの変換（画面の文字）', shown().json, want.json); c.equal('この時点で動いている', code, null)
  copyFileSync(at('build/conv_table.wasm'), `${modules}/table.wasm`)
  await until(() => shown().table !== undefined || code !== null, 30000)
  c.equal('起動したまま足した 2 つめの変換', shown().table, want.table); c.equal('同じプロセスのまま', code, null)
  writeFileSync(`${modules}/zz.wasm`, 'not wasm')
  await until(() => code !== null, 30000)
  c.ok('壊れたモジュールは理由を出して、アプリは落ちない', code === 0 && /変換できませんでした/.test(shown().zz), [code, shown().zz?.slice(0, 120), err.slice(0, 300)])
  c.equal('アプリ本体は同じファイル', sha(readFileSync(host)), before)
  c.ok('2 つは別のモジュール', sha(readFileSync(at('build/conv_json.wasm'))) !== sha(readFileSync(at('build/conv_table.wasm'))))
  c.env.host = 'wasmtime 52（Rust の crate）、AppKit のウィンドウ'
}
