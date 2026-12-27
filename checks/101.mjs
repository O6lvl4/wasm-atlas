import { writeFileSync, readFileSync } from 'node:fs'
import { at, until, sha, sh, tmp } from '../lib/tools.mjs'
import { gateway } from '../host/greengrass/run.mjs'

const name = 'atlas.Aggregate', out = `/var/lib/greengrass/work/${name}/out`
export default async c => {
  c.substitute('検証機 1 台の代わりに、この Mac の Linux コンテナ 1 台で AWS IoT Greengrass nucleus lite 2.7.0 を動かした')
  const dir = tmp(c, '101'), gg = await gateway(c, 'atlas-greengrass-101', dir)
  // Five minutes of readings from two sensors, one every 5 seconds, one line resent.
  const readings = Array.from({ length: 120 }, (_, i) => ({ sensor: i % 2 + 1, seq: i, at: Math.floor(i / 2) * 5, milli: 20000 + (i * 7919) % 5000 }))
  const lines = readings.map(r => `${r.sensor} ${r.seq} ${r.at} ${r.milli}`); lines.push(lines[10])
  writeFileSync(`${dir}/readings.txt`, lines.join('\n') + '\n')
  gg.exec(['mkdir', '-p', '/site']); sh('docker', ['cp', `${dir}/readings.txt`, `${gg.name}:/site/readings.txt`]); gg.exec(['chmod', '-R', 'a+rX', '/site'])
  // What each version has to answer, worked out here.
  const right = window => [1, 2].flatMap(sensor => Array.from({ length: 300 / window }, (_, k) => { const x = readings.filter(r => r.sensor === sensor && Math.floor(r.at / window) === k).map(r => r.milli)
    return { sensor, window_start: k * window, mean_milli: Math.floor(x.reduce((a, b) => a + b, 0) / x.length + 0.5), max_milli: Math.max(...x), count: x.length } }))

  const recipe = readFileSync(at('host/greengrass/atlas.Aggregate.yaml'), 'utf8')
  for (const [version, window] of [['1.0.0', 60], ['2.0.0', 30]])
    gg.release(name, version, recipe.replace('ComponentVersion: VERSION', `ComponentVersion: ${version}`).replace('"WINDOW"', `"${window}"`), { nautra: at('.tools/nautra-linux-aarch64/nautra'), 'aggregate.wasm': at('build/iot_aggregate.wasm') })
  const seen = []
  const deploy = async version => {
    gg.exec(['rm', '-rf', out]) // nothing of the version before may answer for this one
    const id = gg.deploy(name, version)
    const from = await until(() => { const f = gg.file(`${out}/from`).trim(); return f.includes(`/${version}/`) && gg.file(`${out}/result.json`) && f }, 90000, 1000)
    const text = gg.file(`${out}/result.json`), r = JSON.parse(text)
    seen.push({ version, id, window: r.window_s })
    return { text, windows: r.windows, window: r.window_s, from }
  }
  const v1 = await deploy('1.0.0')
  c.equal('v1 は 60 秒の窓で集計する', [v1.window, v1.windows], [60, right(60)])
  const v2 = await deploy('2.0.0')
  c.equal('v2 を配ると 30 秒の窓に変わる', [v2.window, v2.windows], [30, right(30)])
  const back = await deploy('1.0.0')
  c.equal('v1 に戻すと、元の集計結果と 1 バイトも違わない', sha(back.text), sha(v1.text))
  c.ok('対照: v1 と v2 の結果は違う', v1.text !== v2.text)
  c.equal('3 回とも別々の配布として Greengrass が処理した', new Set(seen.map(s => s.id)).size, 3)
  c.ok('動いているのは Greengrass が起動したサービス', gg.exec(['systemctl', 'is-active', `ggl.${name}.service`]).text.trim() === 'active' && gg.exec(['systemctl', 'show', '-p', 'User', `ggl.${name}.service`]).text.includes('gg_component'), gg.exec(['systemctl', 'show', '-p', 'User,ActiveState', `ggl.${name}.service`]).text.trim())
  c.env.greengrass = gg.log('ggl.core.ggdeploymentd.service').match(/Nucleus version: ([\d.]+)/)?.[1]; c.env.deployments = seen
}
