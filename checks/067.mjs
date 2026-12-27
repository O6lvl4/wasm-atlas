import { at, must, sh, start, tmp, until, sleep } from '../lib/tools.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
const name = 'atlas-redis-67', spin = at('.tools/k8s-bin/spin')
export default async c => {
  const dir = tmp(c, '067')
  c.cleanup(() => sh('docker', ['rm', '-f', '-v', name]))
  sh('docker', ['rm', '-f', '-v', name])
  must('docker', ['run', '-d', '--name', name, '-p', '127.0.0.1::6379', 'redis:8-alpine', 'redis-server', '--save', ''])
  const port = must('docker', ['port', name, '6379/tcp']).text.trim().split(':').pop()
  const cli = (args, opt) => must('docker', ['exec', '-i', name, 'redis-cli', ...args], opt).text.trim()
  await until(() => cli(['ping']) === 'PONG')
  writeFileSync(`${dir}/spin.toml`, readFileSync(at('infra/redis/spin.toml.in'), 'utf8').replace('@REDIS@', `redis://127.0.0.1:${port}`).replace('@SOURCE@', at('build/redis-trigger.wasm')))
  c.equal('購読前に送ったものは誰にも届かない', cli(['publish', 'texts', 'too early']), '0')

  const p = start(spin, ['up', '-f', `${dir}/spin.toml`, '--state-dir', `${dir}/state`], { env: { ...process.env, SPIN_DATA_DIR: `${dir}/data`, XDG_CACHE_HOME: `${dir}/cache` } })
  c.cleanup(() => p.kill())
  let log = ''
  p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d)
  await until(() => cli(['pubsub', 'numsub', 'texts']).split('\n')[1] === '1', 60000)
  const lines = () => log.split('\n').filter(l => l.startsWith('converted '))
  // upper case, then the order of the characters reversed; worked out by hand
  const samples = [['hello', 'OLLEH'], ['Wasm と Redis', 'SIDER と MSAW'], ['a-1 b-2', '2-B 1-A']]
  c.equal('購読を始めてから送った 3 件はそれぞれ 1 つの購読者に届いた', samples.map(([m]) => cli(['-x', 'publish', 'texts'], { input: m })), ['1', '1', '1'])
  await until(() => lines().length >= 3, 20000).catch(() => {})
  await sleep(500)
  // Spin runs one instance per message, so the lines may come in any order.
  c.equal('3 種類の変換結果がログに現れる（送った数だけ）', lines().sort(), samples.map(([a, b]) => `converted "${a}" -> "${b}"`).sort())
  cli(['publish', 'other', 'hello'])
  cli(['-x', 'publish', 'texts'], { input: Buffer.from([0xff, 0xfe]) })
  cli(['publish', 'texts', 'after'])
  await until(() => lines().length >= 4, 20000).catch(() => {})
  c.equal('別のチャンネルと UTF-8 でない入力からは結果が出ず、次の入力は処理される', lines().slice(3), ['converted "after" -> "RETFA"'])
  c.measure('Spin / Redis', `${must(spin, ['--version']).text.trim()} / ${cli(['info', 'server']).match(/redis_version:(\S+)/)[1]}`)
}
