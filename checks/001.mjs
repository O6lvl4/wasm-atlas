import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { must, sh, sha, wasmtime, tmp, at } from '../lib/tools.mjs'
import { median, ms } from '../lib/check.mjs'
export default async c => {
  c.env.engine = must(wasmtime, ['--version']).text.trim()
  const dir = tmp(c, '001')
  writeFileSync(`${dir}/cache.toml`, `[cache]\ndirectory = "${dir}/cache"\n`)
  const run = () => must(wasmtime, ['run', '-C', `cache-config=${dir}/cache.toml`, 'build/blend.wasm'])
  const first = run(), rest = Array.from({ length: 10 }, run)
  const here = sha(first.out)
  c.ok('2回目以降も同じ画素', rest.every(r => sha(r.out) === here), here)
  c.measure('初回（コンパイルを含む）', ms(first.ms)); c.measure('2回目以降の中央値', ms(median(rest.map(r => r.ms))))
  // The other machines run the same .wasm in CI (.github/workflows/platforms.yml).
  const seen = [['このMac', process.arch, here]]
  for (const os of ['linux-x64', 'linux-arm64', 'windows-x64', 'macos-arm64']) {
    const f = at(`evidence/ci/${os}.json`)
    if (existsSync(f)) { const r = JSON.parse(readFileSync(f)); seen.push([os, r.arch, r.blend.sha256]); c.equal(`${os} の .wasm が同じファイル`, r.blend.wasm, sha(readFileSync(at('build/blend.wasm')))); c.measure(`${os} 初回 / 2回目以降`, `${ms(r.blend.first_ms)} / ${ms(r.blend.later_ms)}`) }
  }
  c.ok('全端末で画素が一致', seen.every(s => s[2] === here), seen)
  if (!seen.some(s => s[1] === 'x64')) c.block('x86-64 の実機での実行（CI のワークフロー platforms）')
}
