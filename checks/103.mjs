// Image (large, so not kept): docker pull motoserver/moto:latest
import { mkdirSync } from 'node:fs'
import http from 'node:http'
import { start, until, tmp, nautra } from '../lib/tools.mjs'
import { container } from '../host/containers.mjs'
import { line } from '../host/line.mjs'

export default async c => {
  c.substitute('AWS IoT Device Shadow の代わりに moto 5 の Shadow API（版・差分・409 の扱いつき）を、Greengrass の Shadow Manager の代わりに Almide で書いた同期処理を使った')
  const dir = tmp(c, '103'); mkdirSync(`${dir}/state`)
  const moto = container(c, 'atlas-moto-103', ['-m', '400m', '-p', '127.0.0.1::5000'], 'motoserver/moto:latest'), port = moto.port(5000)
  const cloud = async (method, path, service, body) => { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, body: body && JSON.stringify(body), headers: { 'Content-Type': 'application/json', Authorization: `AWS4-HMAC-SHA256 Credential=atlas/20260101/us-east-1/${service}/aws4_request, SignedHeaders=host, Signature=0` } }); return { status: r.status, body: await r.json().catch(() => null) } }
  await until(async () => (await fetch(`http://127.0.0.1:${port}/moto-api/`)).ok, 60000)
  await cloud('POST', '/things/press-a', 'iot', {})
  const operator = async (desired, version) => (await cloud('POST', '/things/press-a/shadow', 'iotdata', { state: { desired }, ...(version ? { version } : {}) }))
  const shadow = async () => (await cloud('GET', '/things/press-a/shadow', 'iotdata')).body

  const net = await line(c, '127.0.0.1', port)
  const run = async (grants, args, input) => { const p = start(nautra, ['run', '--timeout', '10s', ...grants, 'build/iot_shadow.wasm', ...args], { stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, ATLAS_ACCESS_KEY_ID: 'atlas', ATLAS_SECRET_ACCESS_KEY: 'atlas' } })
    let out = '', err = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => err += d); p.stdin.on('error', () => {}); p.stdin.end(input ?? ''); const code = await new Promise(r => p.on('close', r)); return { code, out: out.trim(), err } }
  const state = ['-v', `${dir}/state:/state`]
  // The host signs the requests; the sync program holds no key.
  const sync = () => run([...state, '--auth', `sigv4@127.0.0.1:${net.port},region=us-east-1,service=iotdata,env=ATLAS`], ['sync', `http://127.0.0.1:${net.port}`, 'press-a'])
  const here = async () => JSON.parse((await run(state, ['show'])).out)
  // The guest: no files, no network, two numbers and the readings.
  const readings = [18, 22, 26, 28, 31, 35].join('\n')
  const guest = async () => { const s = await here(); return JSON.parse((await run(['-i'], ['alarms', String(s.threshold), String(s.version)], readings)).out) }

  await operator({ threshold: 30, sample_s: 10 })
  const first = await sync()
  c.equal('最初の同期で、クラウドの設定が現地に届く', [first.code, await here()], [0, { version: 1, threshold: 30, sample_s: 10 }])
  c.equal('Wasm は設定値と版だけを受け取って判定する', await guest(), { over: 2, threshold: 30, version: 1 })

  await net.down()
  await operator({ threshold: 25 }); await operator({ threshold: 27 })
  const cut = await sync()
  c.ok('接続が切れている間、同期は失敗する', cut.code !== 0, cut.err.trim().split('\n').at(-1))
  c.equal('それでも直近の設定を参照できる', [await here(), await guest()], [{ version: 1, threshold: 30, sample_s: 10 }, { over: 2, threshold: 30, version: 1 }])
  await run(state, ['set', 'sample_s', '5'])
  c.equal('切断中に現地で変えた設定は、すぐ現地で効く', (await here()).sample_s, 5)
  c.equal('クラウドにはまだ届いていない', (await shadow()).state.desired, { threshold: 27, sample_s: 10 })

  await net.restore()
  const again = await sync(), s = await shadow()
  c.equal('再接続後に両方向の変更が同期する', [again.code, s.state.desired, await here()], [0, { threshold: 27, sample_s: 5 }, { version: s.version, threshold: 27, sample_s: 5 }])
  c.equal('版は、クラウドの 2 回と現地の 1 回で 4 になる', s.version, 4)
  c.equal('期待した版のしきい値で判定する', await guest(), { over: 3, threshold: 27, version: 4 })

  // Both sides change the same name while apart.
  await net.down(); await run(state, ['set', 'threshold', '99']); await operator({ threshold: 20 }); await net.restore(); await sync()
  c.equal('同じ項目を両側で変えたときは、決めたとおりクラウド側が残る', [(await shadow()).state.desired.threshold, await guest()], [20, { over: 5, threshold: 20, version: 5 }])
  c.equal('古い版を前提にした更新は、サービスが 409 で断る', (await operator({ threshold: 1 }, 2)).status, 409)
  // An answer from before, arriving late: this one is written by hand.
  const late = http.createServer((q, r) => r.end(JSON.stringify({ state: { desired: { threshold: 77 } }, version: 3 }))).listen(0, '127.0.0.1'); c.cleanup(() => late.close())
  await until(() => late.listening)
  const old = await run([...state, '--allow-net', `127.0.0.1:${late.address().port}`], ['sync', `http://127.0.0.1:${late.address().port}`, 'press-a'])
  c.equal('持っている版より古い内容は取り込まない', [old.out, (await here()).threshold], ['ignored version 3: older than 5', 20])
}
