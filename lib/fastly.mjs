// Fastly's local Compute runtime (Viceroy) running a module of build/edge (items 74, 75).
import { request } from 'node:http'
import { createServer } from 'node:net'
import { writeFileSync } from 'node:fs'
import { at, must, start, tmp, until } from './tools.mjs'
export const viceroy = at('.tools/edge/viceroy_v0.23.0_darwin-arm64/viceroy')

const freePort = () => new Promise(r => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)) }) })

// kv: { store: { key: value } }
export async function compute(c, wasm, kv = {}) {
  const dir = tmp(c, `fastly-${c.item.id}`), port = await freePort()
  const toml = `manifest_version = 3\nname = "wasm-atlas"\nlanguage = "other"\n[local_server]\n` + Object.entries(kv).map(([store, entries]) =>
    `[local_server.kv_stores]\n${store} = [${Object.entries(entries).map(([k, v]) => `{key = ${JSON.stringify(k)}, data = ${JSON.stringify(v)}}`).join(', ')}]\n`).join('')
  writeFileSync(`${dir}/fastly.toml`, toml)
  const child = start(viceroy, ['serve', '--addr', `127.0.0.1:${port}`, '-C', `${dir}/fastly.toml`, at(wasm)])
  let log = ''
  child.stdout.on('data', d => log += d); child.stderr.on('data', d => log += d)
  c.cleanup(() => child.kill())
  // The URL as written, sent to the local server with its own host name.
  const send = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const [, host, target] = url.match(/^https?:\/\/([^/?]+)(.*)$/)
    const req = request({ port, host: '127.0.0.1', method, path: target.startsWith('/') ? target : '/' + target, headers: { ...headers, host } }, res => {
      const parts = []
      res.on('data', d => parts.push(d)).on('end', () => resolve({ status: res.statusCode, location: res.headers.location ?? null, body: Buffer.concat(parts).toString() }))
    })
    req.on('error', reject).end(body)
  })
  await until(() => { if (child.exitCode !== null) return true; return send('http://up.example/').then(() => true) })
  if (child.exitCode !== null) throw new Error(log)
  c.env.viceroy = must(viceroy, ['--version']).text.trim()
  return { send, log: () => log, child }
}
