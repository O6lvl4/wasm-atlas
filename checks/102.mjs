import { writeFileSync } from 'node:fs'
import { start, until, sh, tmp, nautra } from '../lib/tools.mjs'
import { container } from '../host/containers.mjs'

export default async c => {
  const dir = tmp(c, '102')
  writeFileSync(`${dir}/mosquitto.conf`, 'listener 1883\nallow_anonymous true\n')
  const broker = container(c, 'atlas-mqtt-102', ['-m', '64m', '-p', '127.0.0.1::1883', '-v', `${dir}/mosquitto.conf:/mosquitto/config/mosquitto.conf:ro`], 'eclipse-mosquitto:2')
  const port = broker.port(1883)
  await until(() => broker.exec(['mosquitto_pub', '-t', 'warm/up', '-m', 'x']).code === 0)

  // Gateway: the bridge (Almide in Wasm, may reach the broker and nothing else) → numbers → the aggregation (may reach nothing).
  const bridge = start(nautra, ['run', '--allow-net', `127.0.0.1:${port}`, '-m', '32m', 'build/iot_bridge.wasm', '127.0.0.1', String(port), 'site/+/temperature', '4000', 'press-a=1,press-b=2'])
  let numbers = '', said = ''; bridge.stdout.on('data', d => numbers += d); bridge.stderr.on('data', d => said += d)
  const ended = new Promise(r => bridge.on('close', r))
  await until(() => said.includes('subscribed'))

  // Two sensors. Each reading is sent once by an independent client; some again with the same ID.
  // The table of right answers is worked out by hand:
  //   press-a: 20.0 21.5 22.0 24.5  → 88.0 / 4 = 22.000
  //   press-b: -3.2 -2.8 -3.1       → -9.1 / 3 = -3.0333… → -3.033
  const right = [{ sensor: 1, mean_milli: 22000, max_milli: 24500, count: 4 }, { sensor: 2, mean_milli: -3033, max_milli: -2800, count: 3 }]
  const send = (sensor, payload, qos = 1) => { const r = broker.exec(['mosquitto_pub', '-q', String(qos), '-t', `site/${sensor}/temperature`, '-m', typeof payload === 'string' ? payload : JSON.stringify(payload)]); if (r.code) throw new Error(r.err) }
  const reading = (id, celsius) => ({ id, at: 1000 + id, celsius })
  send('press-a', reading(1, 20.0)); send('press-b', reading(1, -3.2)); send('press-a', reading(2, 21.5)); send('press-a', reading(2, 21.5)) // the same ID twice
  send('press-b', reading(2, -2.8), 2); send('press-a', reading(3, 22.0)); send('press-b', reading(1, -3.2)); send('press-a', reading(4, 24.5), 0); send('press-b', reading(3, -3.1)); send('press-a', reading(1, 20.0))
  send('press-a', 'hot!'); send('press-a', { id: 9, at: 1, celsius: '90' }); send('press-b', reading(9, 900)); send('press-c', reading(1, 50)); send('press-a', { ...reading(9, 90), operator: 'someone' })
  c.equal('ブリッジは正常に終わる', await ended, 0)

  const lines = numbers.trim().split('\n')
  c.equal('2 台分の 10 件をローカルのトピックで受信した', [1, 2].map(s => lines.filter(l => l.startsWith(`${s} `)).length), [6, 4])
  c.ok('Wasm の集計に渡るのは数値だけ', lines.every(l => /^\d+ \d+ \d+ -?\d+$/.test(l)), lines)
  c.equal('壊れたメッセージ・範囲外・未登録のセンサーは、ホスト側で除かれる', JSON.parse(said.split('\n').find(l => l.startsWith('{'))).refused, { celsius_not_a_number: 1, celsius_out_of_range: 1, not_json: 1, unexpected_field: 1, unknown_sensor: 1 })
  const sum = text => JSON.parse(sh(nautra, ['run', '-i', 'build/iot_aggregate.wasm', '3600'], { input: text }).text), out = sum(numbers)
  c.equal('重複 ID を除いた平均が、センサーごとの正解表と一致する', out.windows.map(({ window_start, ...w }) => w), right)
  c.equal('除いた重複は 3 件', out.resent, 3)
  // With the IDs made different, the same readings give another mean: the table does depend on leaving resends out.
  const distinct = lines.map((l, i) => l.replace(/^(\d+) \d+/, `$1 ${100 + i}`)).join('\n')
  c.ok('対照: 重複を除かなければ正解表と一致しない', sum(distinct).windows.every((w, i) => w.mean_milli !== right[i].mean_milli), sum(distinct).windows.map(w => w.mean_milli))
  c.env.broker = broker.exec(['mosquitto', '-h']).text.split('\n')[0]; c.env.nautra = sh(nautra, ['version']).text.trim()
}
