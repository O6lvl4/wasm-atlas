import { existsSync, readFileSync } from 'node:fs'
import { sh, tmp, at, sha } from '../lib/tools.mjs'
// router says 09:00:00 without a zone (Tokyo), server ends in Z, camera has -05:00. By hand, in UTC; at 00:00:05 four
// lines share the instant and stand in the order of the machines, then of their lines.
const want = [['2026-02-28T23:59:59.250Z', 'camera', 'night mode off'], ['2026-03-01T00:00:00.000Z', 'router', 'link up'], ['2026-03-01T00:00:00.000Z', 'server', 'boot'],
  ['2026-03-01T00:00:01.000Z', 'camera', 'motion'], ['2026-03-01T00:00:02.500Z', 'server', 'ready'], ['2026-03-01T00:00:05.000Z', 'router', 'client joined'],
  ['2026-03-01T00:00:05.000Z', 'router', 'client named'], ['2026-03-01T00:00:05.000Z', 'server', 'login'], ['2026-03-01T00:00:05.000Z', 'camera', 'door open']]
function judge(c, who, r) {
  const shown = r.reports.filter(x => x.kind === 'logs')
  c.equal(`${who}: ページの誤り`, r.reports.filter(x => x.kind === 'error'), [])
  c.equal(`${who}: 期待する順序`, shown[0]?.rows, want)
  c.ok(`${who}: 20 回とも同じ順序（同時刻も）`, shown.length === 20 && shown.every(x => JSON.stringify(x.rows) === JSON.stringify(want)), shown.length)
  c.env[who] = `WebKitGTK ${r.webkitgtk} / GTK ${r.gtk}`
}
export default async c => {
  let seen = 0
  for (const os of ['linux-x64', 'linux-arm64']) {
    const f = at(`evidence/ci/${os}.json`), r = existsSync(f) && JSON.parse(readFileSync(f)).gtk
    if (r) { judge(c, os, r); c.equal(`${os} の .wasm が同じファイル`, r.wasm, sha(readFileSync(at('build/desk.wasm')))); seen++ }
  }
  if (sh('docker', ['info']).code) { if (!seen) c.block('Linux（Docker か CI）'); return }
  const dir = tmp(c, '043'), name = 'atlas-gtk'
  c.cleanup(() => sh('docker', ['rm', '-f', name]))
  // No image is built, so nothing stays behind. WebKit's own sandbox needs namespaces a container does not give.
  const r = sh('docker', ['run', '--rm', '--name', name, '-e', 'WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1', '-e', 'GTK_A11Y=none',
    '-v', `${at('build/app')}:/pages:ro`, '-v', `${at('fixtures/ci/logs')}:/logs:ro`, '-v', `${at('apps/gtk')}:/gtk:ro`, '-v', `${dir}:/out`, 'mirror.gcr.io/library/debian:trixie-slim', 'sh', '-c',
    'apt-get -qq update && apt-get -qq install -y --no-install-recommends python3-gi gir1.2-webkit-6.0 gir1.2-gtk-4.0 xvfb xauth fonts-dejavu-core >/dev/null 2>&1 && timeout 120 xvfb-run -a python3 /gtk/logs.py /pages /logs --check /out/r.json 20'], { timeout: 600000 })
  if (!existsSync(`${dir}/r.json`)) throw new Error(`no report, exit ${r.code}\n${r.err.slice(-1500)}`)
  judge(c, `Linux ${process.arch}（Docker）`, JSON.parse(readFileSync(`${dir}/r.json`)))
}
