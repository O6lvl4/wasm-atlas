import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { sh, sha, wasmtime, tmp, at, must } from '../lib/tools.mjs'
export default async c => {
  // The same three inputs as CI, from fixtures/ci/tidy. What must come out, by hand.
  const want = { 'good.csv': [0, '品番,品名,数量\nA-1,ねじ,10\nB-2,ばね,3\nC-3,歯車,7\n'], 'bad.csv': [2, 'k,v\na,1\nb,2\n'], 'missing.csv': [1, ''] }
  const wasm = sha(readFileSync(at('build/tidy.wasm'))), dir = at('fixtures/ci/tidy')
  const seen = { 'この Mac': Object.fromEntries(Object.keys(want).map(f => { const r = sh(wasmtime, ['run', '--dir', `${dir}::.`, 'build/tidy.wasm', f]); return [f, [r.code, r.text]] })) }
  c.env.engine = must(wasmtime, ['--version']).text.trim()
  const systems = new Set(['macos'])
  // Linux here: a container on Docker's arm64 VM, with the Linux wasmtime of the same version.
  const linux = at('.tools/wasmtime-v52.0.1-aarch64-linux')
  if (existsSync(linux) && !sh('docker', ['info']).code) {
    seen['Linux arm64（Docker）'] = Object.fromEntries(Object.keys(want).map(f => { const r = sh('docker', ['run', '--rm', '--name', 'atlas-tidy', '--network', 'none', '-v', `${linux}:/w:ro`, '-v', `${dir}:/d:ro`, '-v', `${at('build/tidy.wasm')}:/tidy.wasm:ro`, 'mirror.gcr.io/library/debian:trixie-slim', '/w/wasmtime', 'run', '--dir', '/d::.', '/tidy.wasm', f]); return [f, [r.code, r.text]] }))
    systems.add('linux')
  }
  for (const os of ['linux-x64', 'linux-arm64', 'windows-x64', 'macos-arm64']) {
    const f = at(`evidence/ci/${os}.json`); if (!existsSync(f)) continue
    const r = JSON.parse(readFileSync(f)); if (!r.tidy) continue
    c.equal(`${os} の .wasm が同じファイル`, r.tidy.wasm, wasm); systems.add(os.split('-')[0])
    seen[os] = Object.fromEntries(Object.entries(r.tidy.runs).map(([k, v]) => [k, [v.code, Buffer.from(v.stdout, 'base64').toString()]]))
  }
  for (const [os, r] of Object.entries(seen)) c.equal(`${os}: 出力のバイト列と終了コード`, r, want)
  c.measure('比べた OS', Object.keys(seen).join('、'))
  const rest = ['linux', 'windows'].filter(s => !systems.has(s))
  if (rest.length) c.block(`${rest.map(s => ({ linux: 'Linux', windows: 'Windows' })[s]).join(' と ')} での実行（CI のワークフロー platforms）`)
}
