import { readFileSync } from 'node:fs'
import { at } from '../lib/tools.mjs'
import { workers } from '../lib/workers.mjs'
export default async c => {
  const api = await workers(c, 'native/edge/workers/units.mjs', ['build/edge/units.wasm', 'build/edge/units.js'])
  const local = await import(at('build/edge/units.js'))
  await local.init(readFileSync(at('build/edge/units.wasm')))
  // Expected values from the definitions of the units, not from the module.
  const cases = [['1', 'mi', 'km', 1.609344], ['212', 'F', 'C', 100], ['10', 'lb', 'kg', 4.5359237], ['2', 'gal', 'L', 7.570823568], ['36', 'km/h', 'm/s', 10],
    ['12', 'in', 'cm', 30.48], ['1', 'atm', 'hPa', 1013.25], ['1.5', 'kWh', 'MJ', 5.4], ['3', 'MiB', 'byte', 3145728], ['300', 'K', 'C', 26.85]]
  c.equal('単位の異なる 10 件', new Set(cases.map(x => x[1])).size, 10)
  for (const [x, from, to, want] of cases) {
    const url = `https://units.example/?${new URLSearchParams({ value: x, from, to })}`
    const r = await api.get(url), text = await r.text()
    c.equal(`${x} ${from} → ${to} が手元の同じ Wasm と一致`, [r.status, text], [local.status(url), local.body(url)])
    const got = JSON.parse(text)
    c.ok(`${x} ${from} は ${want} ${to}`, r.status === 200 && got.unit === to && Math.abs(got.value - want) < 1e-9 * Math.max(1, Math.abs(want)), got)
  }
  const bad = await api.get('https://units.example/?value=1&from=kg&to=m')
  c.equal('量の違う単位は断る', [bad.status, await bad.json()], [400, { error: 'kg is a mass, m is a length' }])
  c.substitute('Cloudflare の配信網の代わりに、手元で動かした workerd（Workers の実行エンジン）')
}
