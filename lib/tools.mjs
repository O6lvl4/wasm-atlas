import { spawnSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
export const root = fileURLToPath(new URL('..', import.meta.url))
export const at = (...p) => join(root, ...p)
const pick = (local, name) => existsSync(at(local)) ? at(local) : name
export const wasmtime = pick('.tools/wasmtime-v52.0.1-aarch64-macos/wasmtime', 'wasmtime')
export const nautra = pick('.tools/nautra-macos-aarch64/nautra', 'nautra')
export const sha = b => createHash('sha256').update(b).digest('hex')
// Runs a command to its end. Never throws; the caller looks at code.
export function sh(cmd, args = [], opt = {}) {
  const t0 = performance.now()
  const r = spawnSync(cmd, args, { cwd: root, maxBuffer: 1 << 28, timeout: 300000, ...opt })
  return { code: r.status ?? (r.signal ? 128 : 127), out: r.stdout ?? Buffer.alloc(0), text: String(r.stdout ?? ''), err: String(r.stderr ?? r.error ?? ''), ms: performance.now() - t0 }
}
export const must = (cmd, args, opt) => { const r = sh(cmd, args, opt); if (r.code) throw new Error(`${cmd} ${args.join(' ')}: exit ${r.code}\n${r.err}${r.text}`); return r }
export function start(cmd, args, opt = {}) { return spawn(cmd, args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], ...opt }) }
export const sleep = t => new Promise(r => setTimeout(r, t))
export async function until(f, timeout = 30000, every = 200) {
  const end = Date.now() + timeout
  for (;;) { let v; try { v = await f() } catch {} if (v) return v; if (Date.now() > end) throw new Error('timed out waiting: ' + f); await sleep(every) }
}
export function tmp(c, name) { const d = at('tmp', name); rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); c.cleanup(() => rmSync(d, { recursive: true, force: true })); return d }
