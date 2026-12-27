// What one CI machine does for items 1, 42, 43 and 45: ci.mjs WASMTIME OUTFILE
// The modules come from fixtures/ci, committed because the runners have no Almide; each is named by its hash, which
// the checks compare with build/. Nothing is judged here: the checks do that on what this writes. No dependencies.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { arch, cpus, platform, release, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const wasmtime = resolve(process.argv[2]), out = resolve(process.argv[3]), sha = b => createHash('sha256').update(b).digest('hex')
process.chdir(fileURLToPath(new URL('..', import.meta.url)))
const tmp = mkdtempSync(join(tmpdir(), 'atlas-ci-')), fixture = f => `fixtures/ci/${f}`, hash = f => sha(readFileSync(fixture(f)))
const run = (cmd, args, opt) => { const t = performance.now(), r = spawnSync(cmd, args, { maxBuffer: 1 << 28, timeout: 300000, ...opt }); if (r.error) throw r.error; return { code: r.status, out: r.stdout, err: String(r.stderr), ms: performance.now() - t } }
const must = (...a) => { const r = run(...a); if (r.code) throw new Error(`${a[0]} ${a[1].join(' ')}: exit ${r.code}\n${r.err}${r.out}`); return r }
const os = { linux: 'linux', win32: 'windows', darwin: 'macos' }[platform()]
const result = { os, arch: arch(), release: release(), cpu: cpus()[0]?.model, engine: String(must(wasmtime, ['--version']).out).trim(), run: process.env.GITHUB_RUN_ID ?? null }

// 1: the same pixels, with the first run (compiling) and the later ones (from a cache of its own) apart.
{
  writeFileSync(join(tmp, 'cache.toml'), `[cache]\ndirectory = ${JSON.stringify(join(tmp, 'cache'))}\n`)
  const go = () => must(wasmtime, ['run', '-C', `cache-config=${join(tmp, 'cache.toml')}`, fixture('blend.wasm')])
  const first = go(), later = Array.from({ length: 10 }, go), pixels = sha(first.out)
  if (later.some(r => sha(r.out) !== pixels)) throw new Error('two runs of blend.wasm differ')
  result.blend = { wasm: hash('blend.wasm'), sha256: pixels, bytes: first.out.length, first_ms: first.ms, later_ms: later.map(r => r.ms).sort((a, b) => a - b)[5] }
}
// 45: a file in, bytes and an exit code out.
result.tidy = { wasm: hash('tidy.wasm'), runs: Object.fromEntries(['good.csv', 'bad.csv', 'missing.csv'].map(f => {
  const r = run(wasmtime, ['run', '--dir', `${fixture('tidy')}::.`, fixture('tidy.wasm'), f]); return [f, { code: r.code, stdout: r.out.toString('base64'), sha256: sha(r.out) }] })) }

const pages = join(tmp, 'pages'); mkdirSync(pages)
for (const f of readdirSync('apps/pages')) if (/\.(html|js|css)$/.test(f)) cpSync(join('apps/pages', f), join(pages, f))
for (const f of ['desk.wasm', 'desk.js']) cpSync(fixture(f), join(pages, f))
// 43: the GTK window, on a display that only this process sees.
if (os === 'linux') {
  must('xvfb-run', ['-a', '/usr/bin/python3', 'apps/gtk/logs.py', pages, fixture('logs'), '--check', join(tmp, 'gtk.json'), '20'], { env: { ...process.env, GTK_A11Y: 'none', WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS: '1' } })
  result.gtk = { wasm: hash('desk.wasm'), ...JSON.parse(readFileSync(join(tmp, 'gtk.json'))) }
}
// 42: the .NET window with WebView2.
if (os === 'windows') {
  const app = join(tmp, 'forms'), report = join(tmp, 'webview2.json')
  must('dotnet', ['publish', 'apps/windows', '-c', 'Release', '-r', 'win-x64', '--self-contained', 'false', '-o', app])
  const r = run(join(app, 'AtlasForms.exe'), [pages, fixture('forms'), '--check', report], { timeout: 180000 })
  result.webview2 = { wasm: hash('desk.wasm'), ...(existsSync(report) ? JSON.parse(readFileSync(report)) : { failure: `no report, exit ${r.code} ${r.err}`, reports: [] }) }
}
mkdirSync(dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify(result, null, 2) + '\n')
try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 1000 }) } catch {}      // Windows may still hold the app's files
console.log(JSON.stringify({ ...result, gtk: result.gtk?.webkitgtk, webview2: result.webview2?.failure ?? result.webview2?.webview2 }, null, 1))
