import { readFileSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { randomBytes } from 'node:crypto'
import { start, until, tmp, nautra, sha, sh } from '../lib/tools.mjs'
import { container } from '../host/containers.mjs'
import { gateway } from '../host/gateway.mjs'

const guest = 'build/sec_caller.wasm'
const listening = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)))

export default async c => {
  const dir = tmp(c, '107')
  // The secret manager: Vault, with a login that may read one path and nothing else.
  const root = randomBytes(16).toString('hex')
  const vault = container(c, 'atlas-vault-107', ['-m', '300m', '-p', '127.0.0.1::8200', '-e', `VAULT_DEV_ROOT_TOKEN_ID=${root}`], 'hashicorp/vault:2.2.1', ['server', '-dev', '-dev-listen-address=0.0.0.0:8200'])
  const at = `http://127.0.0.1:${vault.port(8200)}/v1/`
  const api = async (token, method, path, body) => { const r = await fetch(at + path, { method, headers: { 'X-Vault-Token': token }, body: body && JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) } }
  await until(async () => (await api(root, 'GET', 'sys/health')).status === 200)
  const newKey = () => 'atlas-key-' + randomBytes(20).toString('hex')
  const put = key => api(root, 'POST', 'secret/data/registry', { data: { key } })
  await api(root, 'PUT', 'sys/policies/acl/gateway', { policy: 'path "secret/data/registry" { capabilities = ["read"] }' })
  const login = (await api(root, 'POST', 'auth/token/create', { policies: ['gateway'], ttl: '10m' })).body.auth.client_token
  await api(root, 'POST', 'secret/data/other', { data: { key: 'x' } })
  c.equal('ホストの ID で読めるのは登録用の鍵だけ', [(await api(login, 'GET', 'secret/data/registry')).status, (await api(login, 'GET', 'secret/data/other')).status, (await api(login, 'POST', 'secret/data/registry', { data: {} })).status], [404, 403, 403])

  // The service that takes the figures. It repeats the key it was sent, as a careless one might.
  let accepts = newKey(); const received = [], first = accepts
  const service = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', () => {
    const key = (q.headers.authorization ?? '').replace('Bearer ', '')
    if (key !== accepts) return r.writeHead(401).end('{}')
    received.push(JSON.parse(b)); r.end(JSON.stringify({ id: `r-${received.length}`, debug: `authorized with ${key}` })) }) })
  const servicePort = await listening(service); c.cleanup(() => service.close())
  await put(accepts)

  const op = { method: 'POST', destination: 'registry', max_bytes: 300, max_text: 40, fields: { organization: 'text', window_start: 'int', mean_milli: 'int', max_milli: 'int', count: 'int' } }
  const policy = { version: '1', callers: { 'line-a': { organization: 'org-a', operations: ['register_total'] }, 'line-b': { organization: 'org-b', operations: ['register_total'] } }, operations: { register_total: op, read_key: op } }
  const gw = await gateway(c, dir, { policy, vault: at.slice(0, -4), destinations: { registry: { url: `http://127.0.0.1:${servicePort}/totals`, secret: 'registry' } },
    net: [`127.0.0.1:${servicePort}`], secrets: [`VAULT_TOKEN@${new URL(at).host}`] }, { VAULT_TOKEN: login })
  const { port } = gw, skip = gw.log().split('\n').length - 1

  const guestSaw = [], tokens = []
  let n = 0
  const ask = async (caller, operation, body, token = gw.admit(caller, sha(readFileSync(guest))).token) => {
    tokens.push(token)
    const name = `${dir}/run-${++n}`, args = [operation, JSON.stringify(body)]
    const p = start(nautra, ['run', '--secret', `RUN_TOKEN@127.0.0.1:${port}`, '--only', `POST 127.0.0.1:${port}/ops/*`, '--audit', `${name}.audit`, '--record', `${name}.record`, '--timeout', '20s', guest, `http://127.0.0.1:${port}`, ...args],
      { env: { PATH: process.env.PATH, HOME: process.env.HOME, RUN_TOKEN: token } })
    let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d)
    await new Promise(r => p.on('close', r))
    guestSaw.push(args.join(' '), out, err, ...['audit', 'record'].map(x => readFileSync(`${name}.${x}`, 'utf8')))
    // The record keeps response bodies in base64: look inside them too.
    for (const l of readFileSync(`${name}.record`, 'utf8').trim().split('\n')) { const b = JSON.parse(l).end?.body; if (b) guestSaw.push(Buffer.from(b, 'base64').toString()) }
    const env = start(nautra, ['run', '--secret', `RUN_TOKEN@127.0.0.1:${port}`, 'build/sec_job.wasm', 'env', 'RUN_TOKEN'], { env: { PATH: process.env.PATH, HOME: process.env.HOME, RUN_TOKEN: token } })
    let held = ''; env.stdout.on('data', d => held += d); await new Promise(r => env.on('close', r))
    guestSaw.push(held)
    return out.trim() || err.trim()
  }
  const total = organization => ({ organization, window_start: 0, mean_milli: 21500, max_milli: 23000, count: 60 })
  const before = sha(readFileSync(guest))
  c.equal('名前付き操作だけで登録できる', await ask('line-a', 'register_total', total('org-a')), '200 {"accepted":true,"id":"r-1"}')

  accepts = newKey()
  c.equal('対照: 秘密管理側を替えるまでは、古い鍵なので登録先が断る', await ask('line-a', 'register_total', total('org-a')), '502 {"error":"destination_refused"}')
  await put(accepts)
  c.equal('鍵の交換後も、同じゲストのまま登録できる', await ask('line-a', 'register_total', total('org-a')), '200 {"accepted":true,"id":"r-2"}')
  c.equal('ゲストのバイト列は交換の前後で同じ（再配布なし）', sha(readFileSync(guest)), before)

  c.equal('別組織の登録は拒否', await ask('line-a', 'register_total', total('org-b')), '403 {"error":"other_organization"}')
  c.equal('対照: その組織の呼び出し元なら通る', await ask('line-b', 'register_total', total('org-b')), '200 {"accepted":true,"id":"r-3"}')
  c.equal('許可していない操作は拒否', await ask('line-a', 'read_key', total('org-a')), '403 {"error":"operation_not_granted"}')
  c.equal('知らない呼び出し元は拒否', await ask('line-a', 'register_total', total('org-a'), 'made-up'), '403 {"error":"unknown_caller"}')
  c.equal('登録先に届いたのは許可した 3 件だけ', received.map(r => r.organization), ['org-a', 'org-a', 'org-b'])

  const forms = k => [k, Buffer.from(k).toString('base64').replace(/=+$/, '').slice(0, -1), Buffer.from(k).toString('hex')]
  const holds = text => [first, accepts, login, root, ...tokens].some(k => forms(k).some(f => text.includes(f)))
  const seen = guestSaw.join('\n'), log = gw.log().trim().split('\n').slice(skip).map(l => JSON.parse(l))
  c.ok('ゲストの入力・返り値・標準出力・実行記録に鍵も実行用トークンもない', seen.includes('register_total') && seen.includes('"accepted":true') && seen.includes('nautra-secret-') && !holds(seen), `${seen.length} 文字を検査`)
  c.ok('ホストのログにも鍵がない', log.length === 7 && !holds(gw.log() + gw.said()), log.map(l => `${l.decision} ${l.reason}`))
  c.ok('秘密管理のログイン情報は、ホスト側のゲートウェイにも仮の値しか渡っていない', !holds(readFileSync(`${dir}/gw/config.json`, 'utf8') + readFileSync(`${dir}/nautra.toml`, 'utf8')))
  c.ok('対照: 登録先は鍵を返答に含めていて、検査はそれを見つけられる', holds((await (await fetch(`http://127.0.0.1:${servicePort}/`, { method: 'POST', headers: { Authorization: `Bearer ${accepts}` }, body: '{}' })).text())))
  c.env.nautra = sh(nautra, ['version']).text.trim(); c.env.secrets = 'hashicorp/vault:2.2.1（開発モード）'
}
