import { request } from 'node:http'
import { sleep } from '../lib/tools.mjs'
import { workers } from '../lib/workers.mjs'
export default async c => {
  const site = await workers(c, 'native/edge/workers/logs.mjs', ['build/edge/loglines.wasm'])
  const log = Buffer.from(['2026-12-27T10:00:00Z INFO 起動しました', '2026-12-27T10:00:01Z WARN 応答が遅い 東京 → 大阪', '', '形式の違う行 😀', '2026-12-27T10:00:02Z ERROR 接続に失敗 𠮷野'].join('\n'))
  const want = ['[1] INFO  | 起動しました (10:00:00)', '[2] WARN  | 応答が遅い 東京 → 大阪 (10:00:01)', '[3] 形式の違う行 😀', '[4] ERROR | 接続に失敗 𠮷野 (10:00:02)', ''].join('\n')
  // Sends the pieces one at a time over HTTP and notes when each part of the answer came back.
  const send = (pieces, pause) => new Promise((resolve, reject) => {
    const got = [], t0 = performance.now(); let sent = 0
    const req = request(site.url, { method: 'POST', headers: { 'transfer-encoding': 'chunked' } }, res => {
      res.on('data', d => got.push({ d, after: sent })).on('end', () => resolve({ text: Buffer.concat(got.map(g => g.d)).toString(), got, ms: performance.now() - t0 }))
    })
    req.on('error', reject).setNoDelay(true)
    ;(async () => { for (const p of pieces) { req.write(p); sent++; await sleep(pause) } req.end() })()
  })
  const cut = at => { const all = [0, ...at, log.length]; return all.slice(1).map((e, i) => log.subarray(all[i], e)) }
  const pieces = async () => (await site.get('http://logs.example/pieces')).json()

  const whole = await send([log], 0)
  c.equal('1 回で全件を渡した結果', whole.text, want)
  // Every place where a multi-byte character can be cut, two pieces each.
  const inside = [...log.keys()].filter(i => (log[i] & 0xC0) === 0x80)
  const bad = []; let cuts = 0
  for (const at of inside) {
    const r = await send(cut([at]), 4), p = await pieces()
    if (p.length === 2 && p[0][0] === at && p[0][1]) cuts++
    if (r.text !== want) bad.push([at, r.text])
  }
  c.equal(`日本語・絵文字の途中 ${inside.length} か所のどこで切れても、全件処理と同じ行`, bad, [])
  c.ok('Worker には実際に文字の途中で切れた 2 つのチャンクが届いた', cuts >= inside.length * 0.9, `${cuts} / ${inside.length}`)
  const bytes = await send(cut(Array.from({ length: Math.ceil(log.length / 5) - 1 }, (_, i) => (i + 1) * 5)), 3), arrived = await pieces()
  c.equal('5 バイトずつ渡しても同じ行', bytes.text, want)
  c.measure('5 バイトずつの送信', `Worker に ${arrived.length} チャンク、うち文字の途中で終わるもの ${arrived.filter(p => p[1]).length}`)
  const first = bytes.got[0]
  c.ok('最初の行は、送信が終わる前に届く', first.after < Math.ceil(log.length / 5) && first.d.toString().startsWith('[1]'), `${first.after} / ${Math.ceil(log.length / 5)} チャンク送った時点`)
}
