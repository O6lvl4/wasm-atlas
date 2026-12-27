// Serves build/app and keeps what pages post to /report. Both the checks and scripts/devices.mjs use it.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { at } from '../../lib/tools.mjs'
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css', '.jpg': 'image/jpeg', '.mp4': 'video/mp4' }
export async function recorder({ host = '127.0.0.1', port = 0, onReport } = {}) {
  const reports = [], waiting = new Set()
  const s = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), path = normalize(decodeURIComponent(url.pathname))
    if (req.method === 'POST' && path === '/report') {
      let size = 0; const parts = []
      for await (const b of req) { if ((size += b.length) > 1 << 20) return res.writeHead(413).end(); parts.push(b) }
      let data; try { data = JSON.parse(Buffer.concat(parts)) } catch { return res.writeHead(400).end() }
      const r = { item: +url.searchParams.get('item'), name: url.searchParams.get('name'), data }
      reports.push(r); onReport?.(r); for (const w of waiting) w()
      return res.writeHead(204).end()
    }
    try {
      if (path.includes('..')) throw 0
      const body = await readFile(join(at('build/app'), path === '/' ? 'probe.html' : path)), head = { 'content-type': types[extname(path || '.html')] ?? 'text/html; charset=utf-8', 'accept-ranges': 'bytes', 'cache-control': 'no-store' }
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')     // a <video> cannot be moved without ranges
      if (!range) return res.writeHead(200, head).end(body)
      const from = +range[1], to = Math.min(range[2] ? +range[2] : body.length - 1, body.length - 1)
      res.writeHead(206, { ...head, 'content-range': `bytes ${from}-${to}/${body.length}` }).end(body.subarray(from, to + 1))
    } catch { res.writeHead(404).end() }
  })
  await new Promise(ok => s.listen(port, host, ok))
  // Resolves once `f(reports)` gives something.
  const when = (f, timeout = 30000) => new Promise((ok, no) => {
    const look = () => { const v = f(reports); if (v) { clearTimeout(t); waiting.delete(look); ok(v) } }
    const t = setTimeout(() => { waiting.delete(look); no(new Error(`no report in ${timeout} ms, had ${JSON.stringify(reports).slice(0, 500)}`)) }, timeout)
    waiting.add(look); look()
  })
  return { base: `http://127.0.0.1:${s.address().port}`, port: s.address().port, reports, when, close: () => { s.closeAllConnections(); s.close() } }
}
// Chromium builds as old as the engines in TVs. Not in the repository: scripts/devices.mjs engines fetches them.
export const engines = [
  { rev: 499413, major: 63, tv: 'Tizen 5.0（2019 年）と同じ Chromium 63' },
  { rev: 809590, major: 87, tv: 'webOS 22（2022 年）と同じ Chromium 87' }]
export const engine = major => { const e = engines.find(e => e.major === major), bin = at(`.tools/chromium/${e.rev}/chrome-mac/Chromium.app/Contents/MacOS/Chromium`); return { ...e, bin, there: existsSync(bin) } }
export function open(c, e, url, ua) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-chromium-'))
  const p = spawn(e.bin, ['--headless', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', '--window-size=1920,1080', `--user-data-dir=${dir}`, ...(ua ? [`--user-agent=${ua}`] : []), url], { stdio: 'ignore' })
  c.cleanup(async () => { p.kill('SIGKILL'); await new Promise(r => setTimeout(r, 500)); rmSync(dir, { recursive: true, force: true }) })
}
// What people recorded on real devices: evidence/devices/NN-*.json, written by scripts/devices.mjs.
export function recorded(item) {
  const dir = at('evidence/devices'); if (!existsSync(dir)) return []
  return readdirSync(dir).filter(f => f.startsWith(`${item}-`) && f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(dir, f))))
}
