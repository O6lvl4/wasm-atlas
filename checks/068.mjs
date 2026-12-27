// Images (large, so not kept): docker pull motoserver/moto:latest
import { until, wasmtime, sh } from '../lib/tools.mjs'
import { container, network } from '../host/containers.mjs'
import { lambda, endpoint, local, aws } from '../host/lambda/run.mjs'

export default async c => {
  c.substitute('AWS Step Functions Distributed Map と S3 の代わりに moto 5 の実装を、Lambda の代わりに Runtime Interface Emulator を使った（AWS の Step Functions Local は ItemReader を受け付けない）')
  const net = network(c, 'atlas-68')
  // moto's own calls go to localhost:5000. The endpoint sits there, answers for
  // Lambda and passes the rest on to moto at 127.0.0.2.
  const fns = [1, 2, 3, 4].map(i => lambda(c, `atlas-lambda-68-${i}`, 'check_row', net))
  const moto = container(c, 'atlas-moto-68', ['-m', '700m', '--network', net, '-p', '127.0.0.1::5000', '-e', 'SF_EXECUTE_STATE_MACHINE=true', '-e', 'MOTO_STEPFUNCTIONS_EXECUTE=true'], 'motoserver/moto:latest', ['-H', '127.0.0.2', '-p', '5000'])
  const front = endpoint(c, 'atlas-endpoint-68', ['--network', `container:${moto.name}`], 5000, { check_row: fns.map(f => `http://${f.name}:8080`) }, 'http://127.0.0.2:5000')
  const url = `http://127.0.0.1:${moto.port(5000)}`
  await until(async () => (await fetch(`${url}/moto-api/`)).status < 500, 60000)
  await fetch(`${url}/moto-api/config`, { method: 'POST', body: JSON.stringify({ stepfunctions: { execute_state_machine: true } }) })

  // 100 rows, three of them wrong in three different ways, at places chosen here.
  const wrong = { 17: ['s17', 'warm', 'C'], 58: ['s58', '21.5', 'F'], 93: ['s93', '-300', 'C'] }
  const rows = Array.from({ length: 100 }, (_, i) => wrong[i + 1] ?? [`s${i + 1}`, (15 + (i * 37 % 120) / 10).toFixed(1), 'C'])
  const csv = ['id,temperature,unit', ...rows.map(r => r.join(','))].join('\n') + '\n'
  const s3 = { Authorization: 'AWS4-HMAC-SHA256 Credential=atlas/20260101/us-east-1/s3/aws4_request, SignedHeaders=host, Signature=0' }
  for (const [path, body] of [['/atlas-rows', ''], ['/atlas-rows/rows.csv', csv]]) { const r = await fetch(url + path, { method: 'PUT', headers: s3, body }); if (!r.ok) throw new Error(`s3 ${path}: ${r.status}`) }

  // The answer without Step Functions or Lambda: every row in order, one at a time.
  const events = rows.map((r, i) => ({ line: i + 1, row: { id: r[0], temperature: r[1], unit: r[2] } }))
  const serial = events.map(e => JSON.parse(local(wasmtime, 'check_row', JSON.stringify(e)).text))
  c.equal('逐次実行で、仕込んだ 3 行だけが不正になる', serial.filter(r => !r.ok).map(r => r.line), Object.keys(wrong).map(Number))

  const definition = { StartAt: 'Check', States: { Check: { Type: 'Map', MaxConcurrency: 4, Label: 'Rows', End: true,
    ItemReader: { Resource: 'arn:aws:states:::s3:getObject', ReaderConfig: { InputType: 'CSV', CSVHeaderLocation: 'FIRST_ROW' }, Parameters: { Bucket: 'atlas-rows', Key: 'rows.csv' } },
    ItemSelector: { 'index.$': '$$.Map.Item.Index', 'row.$': '$$.Map.Item.Value' },
    ItemProcessor: { ProcessorConfig: { Mode: 'DISTRIBUTED', ExecutionType: 'STANDARD' }, StartAt: 'Line', States: {
      Line: { Type: 'Pass', Parameters: { 'line.$': 'States.MathAdd($.index, 1)', 'row.$': '$.row' }, Next: 'Row' },
      Row: { Type: 'Task', Resource: 'arn:aws:states:::lambda:invoke', Parameters: { FunctionName: 'check_row', 'Payload.$': '$' }, OutputPath: '$.Payload', End: true } } } } } }
  const sfn = (action, body) => aws(url, 'states', `AWSStepFunctions.${action}`, body)
  const { stateMachineArn } = await sfn('CreateStateMachine', { name: 'rows', roleArn: 'arn:aws:iam::123456789012:role/atlas', definition: JSON.stringify(definition) })
  const { executionArn } = await sfn('StartExecution', { stateMachineArn, input: '{}' })
  const done = await until(async () => { const d = await sfn('DescribeExecution', { executionArn }); return d.status !== 'RUNNING' && d }, 180000, 500)
  c.ok('並列ジョブが成功で終わる', done.status === 'SUCCEEDED', done.status === 'SUCCEEDED' ? done.status : done)
  const parallel = JSON.parse(done.output)
  c.equal('100 行すべてを検査した', [parallel.length, new Set(parallel.map(r => r.line)).size], [100, 100])
  c.equal('不正な 3 行を特定し、逐次実行と同じ行番号と理由を返す', parallel.filter(r => !r.ok), serial.filter(r => !r.ok))
  c.equal('残りの行の結果も逐次実行と同じ', parallel, serial)

  const calls = front.logs().trim().split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l))
  const most = Math.max(...calls.map(a => calls.filter(b => b.start <= a.start && b.end > a.start).length))
  c.ok('1 行ずつ Lambda の関数が処理し、複数が同時に動いた', calls.length === 100 && new Set(calls.map(x => x.runtime)).size === 4 && most >= 2, { calls: calls.length, runtimes: new Set(calls.map(x => x.runtime)).size, most })
  c.measure('同時に動いた関数の最大数', `${most}`)
  c.env.moto = moto.exec(['python', '-c', 'import moto; print(moto.__version__)']).text.trim()
}
