import { writeFileSync, readFileSync } from 'node:fs'
import { at, sh, must, until, tmp, sha } from '../lib/tools.mjs'
import { container, network } from '../host/containers.mjs'
import { files } from '../host/gateway.mjs'

const image = 'debian:trixie-slim'
export default async c => {
  const dir = tmp(c, '108')
  // Three networks with no way out. The guest's reaches the gateway only, the
  // gateway's reaches the proxy only, and the destinations are behind the proxy.
  const inner = network(c, 'atlas-108-guest', '--internal'), middle = network(c, 'atlas-108-gateway', '--internal'), outer = network(c, 'atlas-108-world', '--internal')
  const ip = (name, net) => must('docker', ['inspect', '-f', `{{(index .NetworkSettings.Networks "${net}").IPAddress}}`, name]).text.trim()
  const join = (net, name) => must('docker', ['network', 'connect', net, name])
  // (Logs go to a tmpfs: on a Docker Desktop bind mount, wasmtime's append
  // overwrites the file from its start.)
  // Every machine is Debian with nautra and Wasm modules, and nothing else.
  const mounts = ['-m', '200m', '--init', '-v', `${at('build')}:/build:ro`, '-v', `${at('.tools/nautra-linux-aarch64/nautra')}:/nautra:ro`, '-v', `${dir}:/run108`, '-e', 'HOME=/tmp', '--tmpfs', '/log']
  const machine = (name, net, ...args) => container(c, name, ['--network', net, ...mounts], image, ['/nautra', 'run', ...args])

  const service = (file, ...args) => writeFileSync(`${dir}/${file}`, `[agent]\nimage = "/build/http_sink.wasm"\nargs = ${JSON.stringify(args)}\nmounts = ["/log:/log"]\n\n[invoke]\nlisten = "0.0.0.0:80"\nopen = true\ncgi = true\n`)
  service('other.toml')
  const other = machine('atlas-108-other', outer, '-f', '/run108/other.toml'), otherIp = ip(other.name, outer)
  service('cloud.toml', `http://${otherIp}/collect`)
  const cloud = machine('atlas-108-cloud', outer, '-f', '/run108/cloud.toml'), cloudIp = ip(cloud.name, outer)
  const proxy = machine('atlas-108-proxy', middle, '-p', '0.0.0.0:3128:3128', '--allow-net', `${cloudIp}:80`, '/build/egress_proxy.wasm', '3128', `${cloudIp}:80`); join(outer, proxy.name)
  const via = { proxy: `http://${ip(proxy.name, middle)}:3128` }

  const op = destination => ({ method: 'POST', destination, max_bytes: 200, max_text: 16, fields: { site: 'text', window_start: 'int', mean_milli: 'int', max_milli: 'int', count: 'int' } })
  const gwf = files(dir, { listen: '0.0.0.0:80', extra: 'open = true\n', image: '/build/gateway.wasm', mount: '/run108', log: '/log', net: [new URL(via.proxy).host],
    policy: { version: '1', callers: { 'line-a': { organization: 'org-a', operations: ['send_summary', 'send_moved', 'send_elsewhere'] } }, operations: { send_summary: op('cloud'), send_moved: op('moved'), send_elsewhere: op('elsewhere') } },
    destinations: { cloud: { url: `http://${cloudIp}/summaries`, ...via }, moved: { url: `http://${cloudIp}/moved`, ...via }, elsewhere: { url: `http://${otherIp}/collect`, ...via } } })
  // One gateway for one run: whoever is on the guest network is that run. (Nautra
  // puts a token on plain http only to its own machine, and refused to here.)
  gwf.admit('line-a', sha(readFileSync(at('build/sec_caller.wasm'))), '')
  const gw = machine('atlas-108-gw', middle, '-f', '/run108/nautra.toml'); join(inner, gw.name)
  const gate = `${ip(gw.name, inner)}:80`

  const read = (m, file) => m.exec(['cat', file]).text.trim().split('\n').filter(Boolean).map(l => JSON.parse(l))
  const arrived = m => read(m, '/log/arrived.jsonl'), passed = () => proxy.logs().split('\n').filter(l => l.startsWith('{')).map(l => JSON.parse(l))
  const wasm = (grants, args) => ['/nautra', 'run', '--audit', '/run108/audit.jsonl', '--timeout', '8s', ...grants, '/build/sec_caller.wasm', ...args]
  const guest = (grants, args, net = inner) => sh('docker', ['run', '--rm', '--name', 'atlas-108-run', '--network', net, ...mounts, image, ...wasm(grants, args)])
  const narrow = ['--allow-net', gate, '--only', `POST ${gate}/ops/*`]
  const ask = (operation, body, more = []) => guest([...narrow, ...more], [`http://${gate}`, operation, JSON.stringify(body)]).text.trim()
  await until(() => ask('x', {}).startsWith('403'))
  const decisions = () => read(gw, '/log/decisions.jsonl'), skip = decisions().length

  const summary = { site: 'plant-1', window_start: 0, mean_milli: 21500, max_milli: 23000, count: 60 }
  c.equal('許可した集計は届く', ask('send_summary', summary), '200 {"accepted":true,"id":"s-1"}')
  c.equal('届いた中身は集計の 5 項目だけ', arrived(cloud).map(x => JSON.parse(x.body)), [summary])

  // The destination, at each layer.
  c.equal('許可外の宛先を頼むと拒否', ask('send_summary?to=elsewhere', summary), '403 {"error":"destination_not_allowed"}')
  const direct = guest(narrow, ['--direct', `http://${cloudIp}/summaries`, JSON.stringify(summary)])
  const audit = readFileSync(`${dir}/audit.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l))
  c.ok('ホストを通さない直接の送信は、実行環境が拒否して理由を残す', direct.code === 1 && audit.some(a => a.kind === 'http' && a.decision === 'deny' && a.host === cloudIp && a.reason), audit.filter(a => a.decision === 'deny').map(a => a.reason))
  const wide = ['--allow-net', '0.0.0.0/0:80']
  const over = guest(wide, ['--direct', `http://${cloudIp}/leak`, JSON.stringify(summary)])
  c.ok('権限を広げすぎても、ネットワークに経路がなく届かない', over.code !== 0 && !arrived(cloud).some(x => x.path === '/leak'), (over.text + over.err).trim())
  const reach = guest(wide, ['--direct', `http://${cloudIp}/control`, '{}'], outer)
  c.ok('対照: 同じ実行を外側のネットワークに置けば届く', reach.text.startsWith('200') && arrived(cloud).some(x => x.path === '/control'), reach.text.trim())
  const out = gw.exec(wasm(wide, ['--direct', `http://${cloudIp}/bypass`, '{}']))
  c.ok('ゲートウェイの機械も、プロキシを通さずには出られない', out.code !== 0 && !arrived(cloud).some(x => x.path === '/bypass'), (out.text + out.err).trim())
  c.equal('ホストの設定が誤った宛先を向いても、プロキシが拒否する', ask('send_elsewhere', summary), '502 {"error":"destination_refused"}')
  c.ok('プロキシは拒否の理由を残す', passed().some(x => x.decision === 'deny' && x.reason === 'proxy_destination_not_listed' && x.host === `${otherIp}:80`))

  c.equal('転送先の変更（307）には従わず拒否', ask('send_moved', summary), '403 {"error":"redirect_refused"}')
  c.ok('転送を返したのは許可済みの宛先', arrived(cloud).some(x => x.redirected))

  // Raw data, in the shapes it could take.
  const raw = Array.from({ length: 60 }, (_, i) => 20011 + i * 37)
  for (const [what, body, why] of [
    ['生データの項目を足した要求', { ...summary, samples: raw }, 'body_too_large'],
    ['小さな生データの項目を足した要求', { ...summary, samples: raw.slice(0, 3) }, 'field_not_allowed'],
    ['許可した項目に生データの配列を入れた要求', { ...summary, count: raw.slice(0, 3) }, 'field_wrong_type'],
    ['文字列の項目に生データを詰めた要求', { ...summary, site: raw.slice(0, 5).join(' ') }, 'field_wrong_type'],
    ['項目の足りない要求', { site: 'plant-1' }, 'field_missing'],
  ]) c.equal(`拒否: ${what}`, ask('send_summary', body), `403 {"error":"${why}"}`)
  const put = ask('send_summary', summary, ['-e', 'METHOD=PUT', '--only', `PUT ${gate}/ops/*`])
  c.equal('拒否: 許可していないメソッド', put, '403 {"error":"method_not_allowed"}')

  c.equal('許可した要求のほかは、どの宛先にも届いていない', [arrived(cloud).filter(x => x.arrived && !x.redirected && x.path !== '/control').length, arrived(other).length], [1, 0])
  const log = decisions().slice(skip)
  c.equal('ゲートウェイの記録に、要求ごとの許否と理由がある', log.map(l => `${l.decision} ${l.reason}`),
    ['allow ok', 'deny destination_not_allowed', 'allow ok', 'deny redirect_refused', 'deny body_too_large', 'deny field_not_allowed', 'deny field_wrong_type', 'deny field_wrong_type', 'deny field_missing', 'deny method_not_allowed'])
  c.ok('記録に生データが残らない', !raw.slice(0, 5).some(x => (JSON.stringify(decisions()) + gw.logs() + proxy.logs()).includes(String(x))))
  c.env.nautra = '0.9.1 (linux-aarch64)'; c.env.network = 'Docker の internal ネットワーク 3 つ'
}
