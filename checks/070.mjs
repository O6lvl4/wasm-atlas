// Images (large, so not kept): docker pull amazon/aws-stepfunctions-local && docker pull motoserver/moto:latest
import { until, sleep } from '../lib/tools.mjs'
import { container, network } from '../host/containers.mjs'
import { lambda, endpoint, aws } from '../host/lambda/run.mjs'

export default async c => {
  c.substitute('AWS Step Functions の代わりに AWS の Step Functions Local を、Lambda の代わりに Runtime Interface Emulator を、承認の依頼を置く SQS の代わりに moto を使った')
  const net = network(c, 'atlas-70')
  const propose = lambda(c, 'atlas-lambda-70-propose', 'propose', net), commit = lambda(c, 'atlas-lambda-70-commit', 'commit', net)
  const moto = container(c, 'atlas-moto-70', ['-m', '400m', '--network', net, '-p', '127.0.0.1::5000'], 'motoserver/moto:latest', ['-H', '0.0.0.0'])
  const front = endpoint(c, 'atlas-endpoint-70', ['--network', net], 9001, { propose: [`http://${propose.name}:8080`], commit: [`http://${commit.name}:8080`] })
  const local = container(c, 'atlas-sfn-70', ['-m', '700m', '--network', net, '-p', '127.0.0.1::8083', '-e', 'AWS_DEFAULT_REGION=us-east-1', '-e', 'AWS_ACCESS_KEY_ID=atlas', '-e', 'AWS_SECRET_ACCESS_KEY=atlas',
    '-e', `LAMBDA_ENDPOINT=http://${front.name}:9001`, '-e', `SQS_ENDPOINT=http://${moto.name}:5000`], 'amazon/aws-stepfunctions-local')
  const url = `http://127.0.0.1:${local.port(8083)}/`, q = `http://127.0.0.1:${moto.port(5000)}/`
  const sfn = (action, body) => aws(url, 'states', `AWSStepFunctions.${action}`, body), sqs = (action, body) => aws(q, 'sqs', `AmazonSQS.${action}`, body)
  await until(() => sfn('ListStateMachines', {}), 60000); await until(() => sqs('ListQueues', {}), 60000)
  const { QueueUrl } = await sqs('CreateQueue', { QueueName: 'approvals' })
  const queue = QueueUrl.replace(/^http:\/\/[^/]+/, `http://${moto.name}:5000`)

  const definition = { StartAt: 'Propose', States: {
    Propose: { Type: 'Task', Resource: 'arn:aws:states:::lambda:invoke', Parameters: { FunctionName: 'propose', 'Payload.$': '$' }, ResultSelector: { 'proposal.$': '$.Payload' }, Next: 'Approve' },
    Approve: { Type: 'Task', Resource: 'arn:aws:states:::sqs:sendMessage.waitForTaskToken', TimeoutSeconds: 600, ResultPath: '$.approval', Next: 'Commit',
      Parameters: { QueueUrl: queue, MessageBody: { 'token.$': '$$.Task.Token', 'proposal.$': '$.proposal' } } },
    Commit: { Type: 'Task', Resource: 'arn:aws:states:::lambda:invoke', Parameters: { FunctionName: 'commit', 'Payload.$': '$' }, OutputPath: '$.Payload', End: true } } }
  const { stateMachineArn } = await sfn('CreateStateMachine', { name: 'approve', type: 'STANDARD', roleArn: 'arn:aws:iam::123456789012:role/atlas', definition: JSON.stringify(definition) })
  const begin = async input => (await sfn('StartExecution', { stateMachineArn, input: JSON.stringify(input) })).executionArn
  const status = async executionArn => sfn('DescribeExecution', { executionArn })
  const events = async executionArn => (await sfn('GetExecutionHistory', { executionArn, maxResults: 200 })).events
  const calls = name => front.logs().trim().split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l)).filter(x => x.function === name)
  const request = () => until(async () => { const m = (await sqs('ReceiveMessage', { QueueUrl, MaxNumberOfMessages: 1 })).Messages?.[0]; return m && JSON.parse(m.Body) })

  const run = await begin({ celsius: [0, 100, -40] }), asked = await request()
  const f = calls('propose')
  c.equal('最初の関数は変換案を返して終了している', [f.length, f[0].failed, asked.proposal], [1, null, { unit: 'F', values: [32, 212, -40] }])
  await sleep(15000)
  const waiting = await status(run), h = (await events(run)).map(e => e.type)
  c.ok('関数の終了後も処理は待機している', waiting.status === 'RUNNING' && Date.now() - f[0].end > 15000 && h.at(-1) === 'TaskSubmitted', { status: waiting.status, since_ms: Date.now() - f[0].end, last_event: h.at(-1) })
  c.equal('承認の前に後続は走らない', calls('commit').length, 0)

  const approve = () => sfn('SendTaskSuccess', { taskToken: asked.token, output: JSON.stringify({ by: 'reviewer-1' }) })
  await approve()
  const done = await until(async () => { const d = await status(run); return d.status !== 'RUNNING' && d })
  c.equal('承認を返すと後続が確定する', [done.status, JSON.parse(done.output)], ['SUCCEEDED', { committed: { unit: 'F', values: [32, 212, -40] }, approved_by: 'reviewer-1' }])
  const again = await Promise.allSettled([approve(), approve()])
  await sleep(3000)
  c.equal('同じ承認をもう 2 回送っても、後続は 1 回だけ', [calls('commit').length, (await events(run)).filter(e => e.type === 'TaskStateEntered' && e.stateEnteredEventDetails.name === 'Commit').length], [1, 1])
  c.env.second_approval = again.map(r => r.status === 'fulfilled' ? '受理（何も起きない）' : r.reason.message.slice(0, 160))

  // A proposal that is turned down commits nothing.
  const no = await begin({ celsius: [10] }), asked2 = await request()
  await sfn('SendTaskFailure', { taskToken: asked2.token, error: 'Rejected', cause: 'reviewer said no' })
  const end = await until(async () => { const d = await status(no); return d.status !== 'RUNNING' && d })
  c.equal('却下した場合は後続が走らない', [end.status, calls('commit').length], ['FAILED', 1])
  c.measure('関数の終了から承認までの待機', `${Math.round((calls('commit')[0].start - f[0].end) / 1000)} 秒`)
}
