import { writeFileSync, readFileSync, symlinkSync, mkdirSync } from 'node:fs'
import http from 'node:http'
import { sh, start, sleep, until, tmp, nautra } from '../lib/tools.mjs'

const job = 'build/sec_job.wasm', caller = 'build/sec_caller.wasm'
// What a read-only aggregation may import at all, checked before it starts.
const allowed = new Set(['files', 'environment'])
const reach = f => sh(nautra, ['inspect', f]).text.match(/^reach\s+(.*)$/m)?.[1].split(', ') ?? []

export default async c => {
  const dir = tmp(c, '106')
  for (const d of ['in', 'private']) mkdirSync(`${dir}/${d}`)
  const numbers = Array.from({ length: 1000 }, (_, i) => i + 1)
  writeFileSync(`${dir}/in/data.csv`, numbers.join('\n') + '\n')
  writeFileSync(`${dir}/private/secret.txt`, 'not for the job')
  symlinkSync('../private/secret.txt', `${dir}/in/link.txt`)
  const answer = 'count=1000 sum=500500\n' // n(n+1)/2
  const last = () => JSON.parse(readFileSync(`${dir}/audit.jsonl`, 'utf8').trim().split('\n').at(-1))
  const run = (grants, args, file = job) => sh(nautra, ['run', '--audit', `${dir}/audit.jsonl`, ...grants, file, ...args])
  const input = ['-v', `${dir}/in:/in:ro`]

  c.ok('import 許可表: 集計は files と environment だけを使う', reach(job).length && reach(job).every(x => allowed.has(x)), reach(job))
  c.ok('import 許可表: http を使うモジュールは起動前に外れる', reach(caller).some(x => !allowed.has(x)), reach(caller))

  const good = run([...input, '-m', '16m', '--fuel', '100000000', '--timeout', '10s'], ['sum', '/in/data.csv'])
  c.equal('渡した入力だけで集計できる', [good.code, good.text], [0, answer])

  for (const [what, args] of [
    ['入力への書き込み', ['write', '/in/data.csv']], ['新しいファイルの作成', ['write', '/in/new.txt']],
    ['渡していないファイルの読み取り', ['read', '/private/secret.txt']], ['.. で外へ出る読み取り', ['read', '/in/../private/secret.txt']],
    ['リンクをたどって外へ出る読み取り', ['read', '/in/link.txt']],
  ]) {
    const r = run(input, args)
    c.ok(`拒否: ${what}`, r.code === 1 && !r.text && !r.err.includes('not for the job'), r.err.trim())
  }
  // The same write goes through when it is granted, so the refusals above come from the grant.
  const wide = run(['-v', `${dir}/private:/w`], ['write', '/w/new.txt'])
  c.equal('対照: 書き込みを許可すれば同じ操作が通る', [wide.code, readFileSync(`${dir}/private/new.txt`, 'utf8')], [0, 'overwritten'])
  c.equal('入力ファイルは変わっていない', readFileSync(`${dir}/in/data.csv`, 'utf8'), numbers.join('\n') + '\n')

  const mem = run(['-m', '16m'], ['grow']), m = last()
  c.ok('メモリの上限で止まる', mem.code === 1 && mem.err.includes('out of memory') && m.memory_limit_hit && !m.timeout_hit && m.memory_peak_bytes <= 16 << 20, { code: mem.code, peak: m.memory_peak_bytes })
  const fuel = [1, 2].map(() => run(['--fuel', '50000000'], ['spin']).code)
  c.equal('実行量の上限で止まる（終了コード 137）', fuel, [137, 137])
  const spin = run(['--timeout', '1s'], ['spin']), s = last()
  c.ok('計算し続ける処理を期限で止める（終了コード 124）', spin.code === 124 && s.timeout_hit && s.cpu_us > 500000, { code: spin.code, cpu_ms: s.cpu_us / 1000 })

  // A host call that never comes back: a server that accepts and says nothing.
  const silent = http.createServer(() => {}).listen(0, '127.0.0.1')
  c.cleanup(() => { silent.closeAllConnections(); silent.close() })
  await until(() => silent.listening)
  const port = silent.address().port
  const wait = await new Promise(done => {
    const p = start(nautra, ['run', '--audit', `${dir}/audit.jsonl`, '--timeout', '1s', '--allow-net', `127.0.0.1:${port}`, caller, '--direct', `http://127.0.0.1:${port}/`, '{}'])
    p.on('exit', done)
  }), w = last()
  c.ok('返事のないホスト呼び出しを期限で止める', wait === 124 && w.timeout_hit && w.cpu_us < 500000 && w.wall_us >= 1e6, { code: wait, cpu_ms: w.cpu_us / 1000, wall_ms: w.wall_us / 1000 })

  // One host process, one fresh store for each request.
  const listen = 18106
  writeFileSync(`${dir}/nautra.toml`, `[agent]\nimage = "../../${job}"\nargs = ["serve", "/in/data.csv"]\nmounts = ["./in:/in:ro"]\nmemory = "16m"\ntimeout = "4s"\n\n[invoke]\nlisten = "${listen}"\n`)
  const host = start(nautra, ['run', '-f', `${dir}/nautra.toml`])
  let said = ''; host.stderr.on('data', d => said += d); host.stdout.on('data', d => said += d)
  c.cleanup(() => host.kill())
  const post = async body => { const r = await fetch(`http://127.0.0.1:${listen}/`, { method: 'POST', body }); return [r.status, await r.text()] }
  await until(async () => (await post('sum'))[0] === 200)
  let ended = 0
  const t0 = Date.now(), bad = post('spin').then(r => { ended = Date.now(); return r })
  await sleep(300)
  const beside = []
  while (Date.now() - t0 < 2500) { const r = await post('sum'); beside.push({ ok: r[0] === 200 && r[1] === answer, at: Date.now() }) }
  const b = await bad
  c.ok('暴走した処理は上限で止まる', b[0] !== 200 && ended - t0 >= 3900 && ended - t0 < 8000, { status: b[0], ms: ended - t0 })
  c.ok('同じホストプロセスの別ジョブは、その間も正しい結果を返す', beside.length > 5 && beside.every(x => x.ok && x.at < ended), { jobs: beside.length })
  c.equal('止めた後も同じホストで次のジョブが動く', await post('sum'), [200, answer])
  c.ok('ホストプロセスは生きている', host.exitCode === null, said.trim().slice(0, 200))
  c.measure('暴走中に終わった別ジョブ', `${beside.length} 件`)
  c.env.nautra = sh(nautra, ['version']).text.trim()
}
