import { must, sleep, until, wasmtime } from '../lib/tools.mjs'
import { median, ms } from '../lib/check.mjs'
import { lambda, local } from '../host/lambda/run.mjs'

export default async c => {
  c.substitute('AWS Lambda の代わりに、AWS の Lambda 用ベースイメージに入っている Runtime Interface Emulator で動かした')
  const fn = lambda(c, 'atlas-lambda-66', 'aggregate'), url = `http://127.0.0.1:${fn.port(8080)}/2015-03-31/functions/function/invocations`
  const invoke = async event => { const t = performance.now(), r = await fetch(url, { method: 'POST', body: event }); return { text: await r.text(), ms: performance.now() - t } }
  await until(async () => (await invoke('{"readings":[]}')).text.startsWith('{"sensors"'))
  const reading = (sensor, at, milli) => ({ sensor, at, milli })
  const many = Array.from({ length: 5000 }, (_, i) => reading(`s${i % 7}`, i, (i * 7919) % 50000 - 10000))
  const events = {
    '2 台のセンサー': { readings: [reading('a', 0, 20000), reading('b', 0, -5000), reading('a', 10, 21000), reading('a', 20, 23500), reading('b', 20, -5001)] },
    '空の入力': { readings: [] }, '日本語と記号のセンサー名': { readings: [reading('第3炉 "A"\\\n', 0, 1)] }, '5,000 件': { readings: many },
  }
  // The right answers, worked out here and not taken from the function.
  const right = ({ readings }) => ({ sensors: [...new Set(readings.map(r => r.sensor))].sort().map(sensor => { const x = readings.filter(r => r.sensor === sensor).map(r => r.milli)
    return { sensor, mean: x.reduce((a, b) => a + b, 0) / x.length / 1000, max: Math.max(...x) / 1000, count: x.length } }) })
  const took = []
  for (const [name, event] of Object.entries(events)) {
    const json = JSON.stringify(event), l = local(wasmtime, 'aggregate', json), r = await invoke(json); took.push(r.ms)
    c.ok(`ローカル実行と戻り値が 1 バイトも違わない: ${name}`, l.code === 0 && l.text.length > 0 && l.text === r.text, r.text.slice(0, 160))
    c.equal(`計算が正しい: ${name}`, JSON.parse(r.text), right(event))
  }
  const bad = '{"readings":[{"sensor":"a"}]}', lb = local(wasmtime, 'aggregate', bad), rb = JSON.parse((await invoke(bad)).text)
  c.ok('不正なイベントは、ローカルでは終了コード 1、Lambda では関数のエラーになる', lb.code === 1 && rb.errorType === 'Function.Error' && lb.err.includes(rb.errorMessage.replace(/^Error: /, '').slice(0, 20)), rb)
  c.equal('エラーの後も次のイベントを処理する', (await invoke('{"readings":[]}')).text, '{"sensors":[]}')
  await sleep(35000) // past the client's 30 s read timeout: the runtime has to go on waiting
  c.equal('35 秒間イベントが来なくても、次のイベントを処理する', (await invoke('{"readings":[]}')).text, '{"sensors":[]}')
  c.ok('コンテナの中で動いているのは Wasm と Wasmtime', fn.exec(['/opt/wasmtime', '--version']).text.startsWith('wasmtime 52'), fn.exec(['/opt/wasmtime', '--version']).text.trim())
  c.measure('呼び出しの中央値', ms(median(took)))
  c.env.image = must('docker', ['image', 'inspect', '-f', '{{index .RepoDigests 0}}', 'public.ecr.aws/lambda/provided:al2023']).text.trim()
}
