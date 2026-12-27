// Cloudflare's runtime (workerd) on this machine, started by miniflare (items 71-73, 75).
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { Miniflare } from '../tools/edge/node_modules/miniflare/dist/src/index.js'
import { at, sha } from './tools.mjs'

// main: the Worker's entry module. files: what it imports, by base name.
export async function workers(c, main, files) {
  const modules = Object.fromEntries([main, ...files].map(f => [basename(f), { type: f.endsWith('.wasm') ? 'wasm' : 'esm', contents: f.endsWith('.wasm') ? readFileSync(at(f)) : readFileSync(at(f), 'utf8') }]))
  const mf = new Miniflare({ host: '127.0.0.1', port: 0, workers: [{ config: { name: 'atlas', compatibilityDate: '2026-12-01', manifest: { mainModule: basename(main), modulesRoot: '/', modules } } }] })
  c.cleanup(() => mf.dispose())
  const url = await mf.ready
  for (const f of files.filter(f => f.endsWith('.wasm'))) c.env[basename(f) + '_sha256'] = sha(readFileSync(at(f)))
  c.env.workerd = JSON.parse(readFileSync(at('tools/edge/node_modules/workerd/package.json'))).version
  // manual: a redirect is an answer to look at, not one to follow
  return { url, get: (u, init = {}) => mf.dispatchFetch(u, { redirect: 'manual', ...init }) }
}
