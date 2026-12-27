import { readFileSync, statSync } from 'node:fs'
import { compute } from '../lib/fastly.mjs'
import { at, sha } from '../lib/tools.mjs'
export default async c => {
  const wasm = 'build/edge/kvredirect.wasm', hash = () => sha(readFileSync(at(wasm)))
  const before = [hash(), statSync(at(wasm)).mtimeMs]
  c.env.program_sha256 = before[0]
  const host = 'http://www.example.com'
  const service = await compute(c, wasm, { redirects: { '_key': 'test-key', '/old': `${host}/new`, '/blog': `${host}/articles` } })
  const get = async path => { const r = await service.send(host + path); return [r.status, r.location] }
  const pid = service.child.pid
  c.equal('更新前の転送先', [await get('/old'), await get('/blog'), await get('/none')], [[301, `${host}/new`], [301, `${host}/articles`], [404, null]])
  c.equal('クエリは転送先に引き継ぐ', await get('/old?a=1'), [301, `${host}/new?a=1`])
  const wrong = await service.send(`${host}/_table/old`, { method: 'PUT', body: 'http://evil.example/', headers: { 'x-atlas-key': 'guess' } })
  c.equal('鍵がなければ転送表は変わらない', [wrong.status, await get('/old')], [403, [301, `${host}/new`]])
  const put = await service.send(`${host}/_table/old`, { method: 'PUT', body: `${host}/newer`, headers: { 'x-atlas-key': 'test-key' } })
  c.equal('転送表の 1 件を更新した', put.status, 204)
  c.equal('更新後は転送先が変わり、ほかの項目はそのまま', [await get('/old'), await get('/blog'), await get('/none')], [[301, `${host}/newer`], [301, `${host}/articles`], [404, null]])
  c.equal('プログラムは同じファイル、同じプロセスのまま', [hash(), statSync(at(wasm)).mtimeMs, service.child.pid, service.child.exitCode], [...before, pid, null])
  c.ok('転送先はプログラムの中に書かれていない', !readFileSync(at(wasm)).includes('/newer') && !readFileSync(at(wasm)).includes('/articles'))
  c.substitute('Fastly の配信網と KV Store の代わりに、Fastly 公式のローカル実行環境 Viceroy。更新が全拠点に反映されるまでの動きは確かめていない')
}
