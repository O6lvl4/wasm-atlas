// Puts the gateway (host/gateway, Almide, run by nautra) in front of a check:
// writes its two files and its grants, starts it, and hands out run tokens.
// Node only because the checks are; nothing is decided here.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:net'
import { at, sha, start, until, nautra } from '../lib/tools.mjs'
export const wasm = at('build/gateway.wasm')
export const freePort = () => new Promise(r => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) }) })
export function files(dir, { policy, destinations, vault, collector, listen, net = [], secrets = [], image = wasm, mount = dir, log = `${mount}/log`, extra = '' }) {
  for (const d of ['gw', 'log']) mkdirSync(`${dir}/${d}`, { recursive: true })
  const raw = JSON.stringify(policy), config = { evaluator_sha256: sha(readFileSync(wasm)), destinations, vault, collector, runs: {} }
  const save = () => writeFileSync(`${dir}/gw/config.json`, JSON.stringify(config))
  writeFileSync(`${dir}/gw/policy.json`, raw); save()
  const list = xs => JSON.stringify(xs)
  writeFileSync(`${dir}/nautra.toml`, `[agent]\nimage = ${JSON.stringify(image)}\nmounts = ${list([`${mount}/gw:/gw:ro`, `${log}:/log`])}\nnet = ${list(net)}\nsecrets = ${list(secrets)}\nmemory = "32m"\ntimeout = "15s"\n\n[invoke]\nlisten = "${listen}"\ncgi = true\n${extra}`)
  return {
    policySha: sha(raw), evaluator: config.evaluator_sha256, log: () => existsSync(`${dir}/log/decisions.jsonl`) ? readFileSync(`${dir}/log/decisions.jsonl`, 'utf8') : '',
    // A run gets a token of its own. The runtime holds it; the guest sees a placeholder.
    admit(caller, module, token = randomBytes(24).toString('hex')) { const run_id = randomUUID(); config.runs[sha(token)] = { run_id, caller, module_sha256: module }; save(); return { token, run_id } },
  }
}
export async function gateway(c, dir, options, env = {}) {
  const port = await freePort(), f = files(dir, { ...options, listen: String(port) })
  const p = start(nautra, ['run', '-f', `${dir}/nautra.toml`], { env: { ...process.env, ...env } })
  let said = ''; p.stderr.on('data', d => said += d); p.stdout.on('data', d => said += d)
  c.cleanup(() => p.kill())
  await until(async () => { if (p.exitCode !== null) throw new Error(said); return fetch(`http://127.0.0.1:${port}/`, { method: 'GET' }).then(() => true) })
  return { ...f, port, said: () => said, stop: () => p.kill() }
}
