import { mkdirSync, readFileSync } from 'node:fs'
import { at, sleep, start, until, tmp, nautra, sh } from '../lib/tools.mjs'
import { aws } from '../host/lambda/run.mjs'
import { freePort } from '../host/gateway.mjs'
import { line } from '../host/line.mjs'

export default async c => {
  c.substitute('Kinesis Data Streams の代わりに kinesis-mock 0.6.2 を、Greengrass の Stream Manager の代わりに Almide で書いた送信箱を使った')
  const dir = tmp(c, '104')
  const [plain, tls] = [await freePort(), await freePort()]
  const mock = start('node', [at('.tools/kinesis-mock/main.cjs')], { cwd: at('.tools/kinesis-mock'), env: { PATH: process.env.PATH, KINESIS_MOCK_PLAIN_PORT: String(plain), KINESIS_MOCK_TLS_PORT: String(tls), INITIALIZE_STREAMS: 'summaries:1,repeats:1', LOG_LEVEL: 'ERROR' } })
  c.cleanup(() => mock.kill()); mock.stdout.resume(); mock.stderr.resume()
  const kinesis = (action, body) => aws(`http://127.0.0.1:${plain}/`, 'kinesis', `Kinesis_20131202.${action}`, body, '1.1')
  await until(async () => (await kinesis('DescribeStreamSummary', { StreamName: 'repeats' })).StreamDescriptionSummary.StreamStatus === 'ACTIVE', 60000)
  const received = async StreamName => {
    const { Shards } = await kinesis('ListShards', { StreamName }), all = []
    for (const s of Shards) { let it = (await kinesis('GetShardIterator', { StreamName, ShardId: s.ShardId, ShardIteratorType: 'TRIM_HORIZON' })).ShardIterator
      for (;;) { const r = await kinesis('GetRecords', { ShardIterator: it }); if (!r.Records.length) break; all.push(...r.Records.map(x => JSON.parse(Buffer.from(x.Data, 'base64')))); it = r.NextShardIterator } }
    return all
  }

  const net = await line(c, '127.0.0.1', plain)
  // The outbox under nautra: it may write its spool; to send, it may reach the line, and nautra signs.
  const box = async (spool, args, input = '', send = false) => { mkdirSync(`${dir}/${spool}`, { recursive: true })
    const p = start(nautra, ['run', '-i', '--timeout', '15s', '-v', `${dir}/${spool}:/spool`, ...(send ? ['--auth', `sigv4@127.0.0.1:${net.port},region=us-east-1,service=kinesis,env=ATLAS`] : []), 'build/iot_outbox.wasm', ...args], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ATLAS_ACCESS_KEY_ID: 'atlas', ATLAS_SECRET_ACCESS_KEY: 'atlas' } })
    let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.stdin.on('error', () => {}); p.stdin.end(input); const code = await new Promise(r => p.on('close', r)); return { code, out: out.trim(), err: err.trim() } }
  const flush = (spool, stream) => box(spool, ['flush', `http://127.0.0.1:${net.port}/`, stream], '', true)
  const status = async spool => JSON.parse((await box(spool, ['status'])).out)
  const tally = async (from, to, records) => JSON.parse((await box('tally', ['tally', String(from), String(to)], records.map(r => JSON.stringify(r)).join('\n'))).out)

  // One summary a minute, made by the aggregation from that minute's readings.
  const summary = id => { const r = sh(nautra, ['run', '-i', 'build/iot_aggregate.wasm', '60'], { input: Array.from({ length: 6 }, (_, i) => `1 ${id * 10 + i} ${id * 60 + i * 10} ${20000 + (id * 977 + i * 131) % 3000}`).join('\n') }); return { id, ...JSON.parse(r.text).windows[0] } }
  const made = []
  const cutAt = Date.now(); await net.down()
  const tries = []
  for (let id = 1; id <= 10; id++) {
    await sleep(cutAt + (id - 1) * 60000 + 30000 - Date.now())
    const s = summary(id); made.push(s)
    await box('spool', ['add', '100', 'overwrite'], JSON.stringify(s))
    tries.push((await flush('spool', 'summaries')).code)
  }
  await sleep(cutAt + 600000 - Date.now())
  const cutFor = Date.now() - cutAt
  c.ok('10 分間切断した', cutFor >= 600000, `${(cutFor / 1000).toFixed(1)} 秒`)
  c.equal('切断中の送信は 10 回とも失敗し、10 件が手元に残る', [tries, (await status('spool')).waiting, (await received('summaries')).length], [Array(10).fill(1), 10, 0])
  await net.restore()
  const sent = await flush('spool', 'summaries')
  c.equal('再接続後に 10 件を転送した', [sent.code, sent.out, (await status('spool')).waiting], [0, '10', 0])
  const got = await received('summaries')
  c.equal('受信側で ID を照合: 欠落 0、重複 0', await tally(1, 10, got), { unique: 10, missing: [], duplicates: 0 })
  c.equal('中身も順序も、作ったときのまま', got, made)

  // The answer to a delivery is lost: the outbox cannot know, and sends again.
  for (let id = 11; id <= 15; id++) await box('repeat', ['add', '100', 'reject'], JSON.stringify({ id }))
  net.loseNextAnswer()
  const lost = await flush('repeat', 'repeats'), kept = (await status('repeat')).waiting, again = await flush('repeat', 'repeats')
  c.equal('届いたが返事を失った場合は、手元に残して送り直す', [lost.code, kept, again.code, again.out], [1, 5, 0, '5'])
  const twice = await received('repeats')
  c.equal('受信側の集計が、その重複 5 件を数え、欠落 0 と報告する', await tally(11, 15, twice), { unique: 5, missing: [], duplicates: 5 })
  c.equal('対照: 1 件抜けば欠落として報告する', await tally(1, 10, got.filter(r => r.id !== 4)), { unique: 9, missing: [4], duplicates: 0 })

  // Full: both policies, as decided.
  for (let id = 1; id <= 5; id++) await box('over', ['add', '3', 'overwrite'], JSON.stringify({ id }))
  const over = await status('over')
  c.equal('満杯のとき（overwrite）は古い順に捨て、捨てた数を残す', [over.waiting, over.first, over.dropped], [3, 3, 2])
  const full = []; for (let id = 1; id <= 4; id++) full.push((await box('reject', ['add', '3', 'reject'], JSON.stringify({ id }))).code)
  c.equal('満杯のとき（reject）は新しい記録を断り、古い記録を守る', [full, (await status('reject')).first, (await status('reject')).waiting], [[0, 0, 0, 1], 1, 3])
  c.measure('切断時間', `${(cutFor / 60000).toFixed(1)} 分`)
  c.env.line = net.stats; c.env.spool = readFileSync(`${dir}/spool/state.json`, 'utf8')
}
