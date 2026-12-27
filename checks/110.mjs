import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, copyFileSync } from 'node:fs'
import http from 'node:http'
import { randomBytes } from 'node:crypto'
import { start, until, tmp, nautra, sha, sh } from '../lib/tools.mjs'
import { container } from '../host/containers.mjs'
import { gateway, wasm as gatewayWasm } from '../host/gateway.mjs'

// Image (removed after the runs of this repo): docker pull otel/opentelemetry-collector-contrib:latest
//
// The gateway writes its decisions as OTLP itself, and the same module makes the
// mock requests and the replays (host/gateway, Almide). Kept for a replay, by
// hash: policies and modules; by run: a mock of the request, apart from the log.
const guest = 'build/sec_caller.wasm'
const flat = text => text.trim().split('\n').filter(Boolean).flatMap(l => JSON.parse(l).resourceLogs).flatMap(r => r.scopeLogs).flatMap(s => s.logRecords)
  .map(r => ({ trace: r.traceId, severity: r.severityText, ...Object.fromEntries(r.attributes.map(a => [a.key.replace('atlas.', ''), a.value.stringValue ?? Number(a.value.intValue)])) }))
const listening = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)))
export default async c => {
  const dir = tmp(c, '110'); mkdirSync(`${dir}/logs`)
  writeFileSync(`${dir}/collector.yaml`, `receivers: {otlp: {protocols: {http: {endpoint: "0.0.0.0:4318"}}}}
exporters: {file: {path: /logs/audit.jsonl, flush_interval: 200ms}}
service: {pipelines: {logs: {receivers: [otlp], exporters: [file]}}}
`)
  const collector = container(c, 'atlas-otel-110', ['-m', '256m', '--user', '0', '-p', '127.0.0.1::4318', '-v', `${dir}/logs:/logs`, '-v', `${dir}/collector.yaml:/etc/otelcol-contrib/config.yaml:ro`], 'otel/opentelemetry-collector-contrib:latest')
  const otlp = `http://127.0.0.1:${collector.port(4318)}`
  await until(async () => (await fetch(`${otlp}/v1/logs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).ok)

  for (const d of ['policies', 'modules', 'mocks']) mkdirSync(`${dir}/replay/${d}`, { recursive: true })
  const keep = (kind, data) => { const h = sha(data); writeFileSync(`${dir}/replay/${kind}/${h}`, data); return h }
  const tool = (args, input, grants = []) => sh(nautra, ['run', '-i', ...grants, `${dir}/replay/modules/${evaluator}`, ...args], { input })
  const op = { method: 'POST', destination: 'registry', max_bytes: 300, max_text: 40, fields: { organization: 'text', note: 'text', mean_milli: 'int', count: 'int' } }
  const policy1 = { version: '1', callers: { 'line-a': { organization: 'org-a', operations: ['register_total'] } }, operations: { register_total: op } }
  // Version 2 no longer takes the free text.
  const { note, ...fewer } = op.fields
  const policy2 = { ...policy1, version: '2', operations: { register_total: { ...op, fields: fewer } } }
  const key = 'atlas-key-' + randomBytes(20).toString('hex')
  const service = http.createServer((q, r) => q.resume().on('end', () => r.end('{"id":"r-1"}')))
  const servicePort = await listening(service); c.cleanup(() => service.close())
  const module = keep('modules', readFileSync(guest)), evaluator = keep('modules', readFileSync(gatewayWasm))

  const secrets = [key]
  const vault = http.createServer((q, r) => r.end(JSON.stringify({ data: { data: { key } } }))), vaultPort = await listening(vault); c.cleanup(() => vault.close())
  const gateways = new Map()
  const run = async (policy, body, { operation = 'register_total', direct = false } = {}) => {
    keep('policies', JSON.stringify(policy))
    if (!gateways.has(policy)) { mkdirSync(`${dir}/${policy.version}`); gateways.set(policy, await gateway(c, `${dir}/${policy.version}`, { policy, collector: otlp, vault: `http://127.0.0.1:${vaultPort}`, destinations: { registry: { url: `http://127.0.0.1:${servicePort}/`, secret: 'registry' } }, net: [new URL(otlp).host, `127.0.0.1:${servicePort}`, `127.0.0.1:${vaultPort}`] })) }
    const gw = gateways.get(policy), who = gw.admit('line-a', module), audit = `${dir}/${who.run_id}.audit`
    secrets.push(who.token)
    const p = start(nautra, ['run', '--secret', `RUN_TOKEN@127.0.0.1:${gw.port}`, '--audit', audit, `${dir}/replay/modules/${module}`, ...(direct ? ['--direct', 'http://192.0.2.1/', JSON.stringify(body)] : [`http://127.0.0.1:${gw.port}`, operation, JSON.stringify(body)])],
      { env: { PATH: process.env.PATH, HOME: process.env.HOME, RUN_TOKEN: who.token } })
    let out = ''; p.stdout.on('data', d => out += d); await new Promise(r => p.on('close', r))
    const mock = JSON.parse(tool(['mock'], JSON.stringify({ body, policies: [policy1, policy2] })).text)
    writeFileSync(`${dir}/replay/mocks/${who.run_id}.json`, JSON.stringify({ caller: 'line-a', operation, method: 'POST', destination: '', body: mock }))
    // The runtime's own decisions belong to the same run.
    const sent = tool(['runtime', who.run_id, 'line-a', module, otlp], readFileSync(audit), ['--allow-net', new URL(otlp).host]); if (sent.code) throw new Error(sent.err)
    return { id: who.run_id, out: out.trim() }
  }
  const inputs = [
    { organization: 'org-a', note: '第3炉 担当 佐藤花子', mean_milli: 871236, count: 48213 },
    { organization: 'org-a', note: '第3炉 担当 佐藤花子', mean_milli: 871236, count: 48213, samples: [90417, 90533] },
    { organization: '株式会社よその工場', note: '第3炉 担当 佐藤花子', mean_milli: 871236, count: 48213 },
  ]
  const allowed = await run(policy1, inputs[0]), raw = await run(policy1, inputs[1]), other = await run(policy1, inputs[2])
  const later = await run(policy2, inputs[0]), ungranted = await run(policy1, inputs[0], { operation: 'delete_total' }), direct = await run(policy1, inputs[0], { direct: true })
  const file = `${dir}/logs/audit.jsonl`
  const logs = await until(() => { const l = existsSync(file) && flat(readFileSync(file, 'utf8')); return l && l.filter(x => x.run_id).length >= 11 && l.filter(x => x.run_id) })

  // From here on, only what the collector wrote and what was stored for replays.
  const of = r => logs.filter(l => l.run_id === r.id && l.operation !== 'runtime.http')
  const brief = r => of(r).map(l => [l.decision, l.reason, l.policy_version])
  c.equal('許可した実行を実行 ID で追える', brief(allowed), [['allow', 'ok', '1']])
  c.equal('拒否した実行を実行 ID で追える', [raw, other, later, ungranted].map(r => brief(r)[0]), [['deny', 'field_not_allowed', '1'], ['deny', 'other_organization', '1'], ['deny', 'field_not_allowed', '2'], ['deny', 'unknown_operation', '1']])
  c.ok('実行環境が出した拒否も同じ実行 ID で追える', logs.some(l => l.run_id === direct.id && l.operation === 'runtime.http' && l.decision === 'deny' && l.host === '192.0.2.1' && l.reason), logs.filter(l => l.run_id === direct.id).map(l => `${l.decision} ${l.reason}`))
  c.ok('どの判定にも、実行 ID・モジュールのハッシュ・ポリシーの版・操作名・許否がある', logs.filter(l => l.operation !== 'runtime.http').every(l => l.run_id && l.module_sha256 === module && l.policy_version && l.policy_sha256 && l.operation && l.decision && l.trace === l.run_id.replaceAll('-', '')))

  const replay = (l, policy = '') => { const r = tool(['replay', l.run_id, policy], '', ['-v', `${dir}/logs:/logs:ro`, '-v', `${dir}/replay:/store:ro`]); try { return JSON.parse(r.text) } catch { return r.err.trim() } }
  c.equal('再現に使うのは、判定したときと同じモジュール', [...new Set(logs.filter(l => l.evaluator_sha256).map(l => l.evaluator_sha256))], [sha(readFileSync(`${dir}/replay/modules/${evaluator}`))])
  for (const [what, r] of [['生データの項目', raw], ['別組織', other], ['版 2 で外した項目', later], ['無い操作', ungranted], ['許可', allowed]])
    c.equal(`保存した版と模擬入力から同じ判定になる: ${what}`, replay(of(r)[0]), brief(r)[0])
  c.equal('対照: 版 2 の拒否は、版 1 で再現すると許可になる（理由は版で決まる）', replay(of(later)[0], of(allowed)[0].policy_sha256), ['allow', 'ok', '1'])
  const p1 = of(allowed)[0].policy_sha256
  copyFileSync(`${dir}/replay/policies/${of(later)[0].policy_sha256}`, `${dir}/replay/policies/${p1}`)
  c.ok('保存した版が書き換わっていれば、再現に使わない', String(replay(of(allowed)[0])).includes('was changed'), replay(of(allowed)[0]))

  // Nothing of the contents, in the log or in the mocks.
  const words = ['佐藤', '第3炉', 'よその工場', '871236', '48213', '90417', '90533', 'samples']
  const text = readFileSync(file, 'utf8') + collector.logs(), mocks = readdirSync(`${dir}/replay/mocks`).map(f => readFileSync(`${dir}/replay/mocks/${f}`, 'utf8')).join('\n')
  const found = (t, xs) => xs.filter(x => t.includes(x) || t.includes(Buffer.from(x).toString('base64').replace(/=+$/, '').slice(0, -1)))
  c.equal('ログに鍵も実行用トークンもない', found(text, secrets), [])
  c.equal('ログに入力本文がない', found(text, words), [])
  c.equal('模擬入力にも元の値がない', found(mocks, [...secrets, ...words]), [])
  c.equal('対照: この探し方は元の入力なら全部見つける', found(JSON.stringify(inputs), words), words)
  c.measure('OpenTelemetry Collector が書いた記録', `${logs.length} 件`)
  c.env.collector = sh('docker', ['exec', collector.name, '/otelcol-contrib', '--version']).text.trim(); c.env.nautra = sh(nautra, ['version']).text.trim()
}
