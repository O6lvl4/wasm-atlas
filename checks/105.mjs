import { writeFileSync, readFileSync, mkdirSync } from 'node:fs'
import { at, must, sh, sleep, start, until, tmp, nautra } from '../lib/tools.mjs'
import { container, network } from '../host/containers.mjs'
import { gateway } from '../host/greengrass/run.mjs'

const name = 'atlas.Summary', out = `/var/lib/greengrass/work/${name}/out`
export default async c => {
  c.substitute('AWS IoT Core の代わりに、相互 TLS とトピックの許可表を付けた mosquitto を使った。Greengrass は本物の nucleus lite 2.7.0 で、IPC の認可もその実装')
  const dir = tmp(c, '105'), certs = `${dir}/certs`; mkdirSync(certs)
  // A certificate authority for this run only, and what IoT Core would have issued.
  const ssl = (...a) => must('/usr/bin/openssl', a, { cwd: certs })
  ssl('req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-keyout', 'ca.key', '-out', 'ca.pem', '-subj', '/CN=atlas test CA')
  for (const [file, cn] of [['server', 'atlas-iot-105'], ['device', 'atlas-gateway'], ['reader', 'cloud-reader']]) {
    writeFileSync(`${certs}/${file}.ext`, `subjectAltName=DNS:${cn}\n`)
    ssl('req', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${file}.key`, '-out', `${file}.csr`, '-subj', `/CN=${cn}`)
    ssl('x509', '-req', '-days', '2', '-in', `${file}.csr`, '-CA', 'ca.pem', '-CAkey', 'ca.key', '-CAcreateserial', '-out', `${file}.pem`, '-extfile', `${file}.ext`)
  }
  must('chmod', ['-R', 'a+rX', certs])
  writeFileSync(`${dir}/mosquitto.conf`, 'listener 8883\ncafile /certs/ca.pem\ncertfile /certs/server.pem\nkeyfile /certs/server.key\nrequire_certificate true\nuse_identity_as_username true\nacl_file /mosquitto/config/acl\nlog_type all\n')
  // The IoT policy's part: the device may publish the summary (and its own $aws topics); only the reader sees all.
  writeFileSync(`${dir}/acl`, 'user atlas-gateway\ntopic write atlas/plant-1/summary\ntopic readwrite $aws/things/atlas-gateway/#\n\nuser cloud-reader\ntopic read #\ntopic read $aws/#\n')
  const net = network(c, 'atlas-105')
  const cloud = container(c, 'atlas-iot-105', ['-m', '64m', '--network', net, '-v', `${certs}:/certs:ro`, '-v', `${dir}/mosquitto.conf:/mosquitto/config/mosquitto.conf:ro`, '-v', `${dir}/acl:/mosquitto/config/acl:ro`], 'eclipse-mosquitto:2')
  const tls = who => ['-h', 'atlas-iot-105', '-p', '8883', '--cafile', '/certs/ca.pem', '--cert', `/certs/${who}.pem`, '--key', `/certs/${who}.key`]
  const reader = start('docker', ['exec', cloud.name, 'mosquitto_sub', ...tls('reader'), '-t', '#', '-v'])
  let arrived = ''; reader.stdout.on('data', d => arrived += d); reader.stderr.on('data', d => arrived += d); c.cleanup(() => reader.kill())
  await until(() => cloud.logs().includes('cloud-reader'))

  // Sixty readings in one minute; every value is one that no summary could contain by chance.
  const readings = Array.from({ length: 60 }, (_, i) => ({ seq: i + 1, at: i, milli: 20011 + (i * 7919) % 6007 }))
  writeFileSync(`${dir}/readings.txt`, readings.map(r => `1 ${r.seq} ${r.at} ${r.milli}`).join('\n') + '\n')
  // An aggregation that slips the readings into its answer.
  const milli = readings.map(r => r.milli), mean = Math.floor(milli.reduce((a, b) => a + b, 0) / 60 + 0.5), max = Math.max(...milli)
  const honest = { window_s: 60, resent: 0, windows: [{ sensor: 1, window_start: 0, mean_milli: mean, max_milli: max, count: 60 }] }
  const leaky = { ...honest, windows: [{ ...honest.windows[0], samples: milli }] }
  writeFileSync(`${dir}/leaky.json`, JSON.stringify(leaky))

  const gg = await gateway(c, 'atlas-greengrass-105', dir, { endpoint: 'atlas-iot-105', certs, options: ['--network', net] })
  gg.exec(['mkdir', '-p', '/site']); for (const f of ['readings.txt', 'leaky.json']) sh('docker', ['cp', `${dir}/${f}`, `${gg.name}:/site/${f}`]); gg.exec(['chmod', '-R', 'a+rX', '/site'])
  await until(() => cloud.logs().includes('atlas-gateway'), 60000)
  gg.release(name, '1.0.0', readFileSync(at('host/greengrass/atlas.Summary.yaml'), 'utf8'), { nautra: at('.tools/nautra-linux-aarch64/nautra'), 'aggregate.wasm': at('build/iot_aggregate.wasm'), 'guard.wasm': at('build/iot_guard.wasm'), 'forward.py': at('host/greengrass/forward.py') })
  gg.deploy(name, '1.0.0')
  await until(() => gg.exec(['ls', `${out}/done`]).code === 0, 120000, 1000)
  const said = f => gg.file(`${out}/${f}`).trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return l } })
  await sleep(2000)

  c.equal('要約の送信は許可される', said('allowed.jsonl').map(x => x.decision), ['allow'])
  const got = arrived.trim().split('\n').filter(l => l.startsWith('atlas/')), body = got.map(l => JSON.parse(l.slice(l.indexOf('{'))))
  c.equal('クラウド側に届いたのは、決めたトピックの 1 件だけ', got.map(l => l.split(' ')[0]), ['atlas/plant-1/summary'])
  c.equal('平均・最大・件数が 60 件から計算した値と一致する', body, [{ sensor: 1, minute: 0, mean: mean / 1000, max: max / 1000, count: 60 }])
  // The maximum is one of the readings; it is there by agreement. No other may be.
  const raw = milli.filter(m => m !== max).flatMap(m => [String(m), String(m / 1000)])
  c.equal('送信内容に生データが入っていない', raw.filter(x => arrived.includes(x)), [])
  for (const [what, f] of [['生データ用のトピック', 'other-topic.jsonl'], ['別の工場のトピック', 'other-plant.jsonl']])
    c.ok(`許可外のトピックへの送信は拒否される: ${what}`, said(f).length === 1 && said(f)[0].decision === 'deny' && said(f)[0].reason === 'UnauthorizedError', said(f))
  c.ok('生データを紛れ込ませた集計結果は、出力検証で止まる', gg.exec(['ls', `${out}/leaky-refused`]).code === 0 && gg.file(`${out}/leaky-lines.jsonl`).trim() === '', gg.file(`${out}/leaky-refusal.txt`).trim())

  const guard = x => sh(nautra, ['run', '-i', 'build/iot_guard.wasm'], { input: JSON.stringify(x) })
  c.equal('対照: 同じ検証は、正しい集計結果なら通す', guard(honest).code, 0)
  c.equal('1 件だけの要約、1 分でない窓も止める', [guard({ ...honest, windows: [{ ...honest.windows[0], count: 1 }] }).code, guard({ ...honest, window_s: 30 }).code], [1, 1])
  // Past the nucleus, with the device's own certificate: the broker's list still holds.
  const before = arrived.length, pub = topic => cloud.exec(['mosquitto_pub', ...tls('device'), '-i', 'atlas-probe', '-q', '1', '-t', topic, '-m', '"probe"'])
  pub('atlas/plant-1/raw'); pub('atlas/plant-1/summary'); await sleep(1500)
  c.equal('機器の証明書を直接使っても、受信側の許可表が許可外のトピックを落とす', arrived.slice(before).trim().split('\n').filter(l => l.startsWith('atlas/')), ['atlas/plant-1/summary "probe"'])
  c.env.greengrass = '2.7.0'; c.env.broker = cloud.exec(['mosquitto', '-h']).text.split('\n')[0]
}
