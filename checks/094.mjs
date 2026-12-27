import { envoy, upstream } from '../lib/envoy.mjs'
import { until } from '../lib/tools.mjs'
import { median } from '../lib/check.mjs'
export default async c => {
  const api = await upstream(c, (req, res) => { req.url === '/slow' ? setTimeout(() => res.end('slow'), 100) : res.end('fast') })
  const proxy = await envoy(c, { plugin: 'timing', clusters: { api: api.port } })
  for (let i = 0; i < 10; i++) for (const path of ['/slow', '/fast']) await (await fetch(proxy.url + path)).text()
  // The figures are the ones the filter wrote from on_log, not this process's clock.
  const rows = await until(() => {
    const r = [...proxy.logs().matchAll(/atlas timing path=(\S+) us=(\d+)/g)].map(m => [m[1], m[2] / 1000])
    return r.length >= 20 && r
  })
  const of = path => rows.filter(r => r[0] === path).map(r => r[1])
  c.equal('経路ごとに 10 件ずつ記録された', [of('/slow').length, of('/fast').length, rows.length], [10, 10, 20])
  const slow = median(of('/slow')), fast = median(of('/fast'))
  c.ok('中央値の差が 80 ms 以上', slow - fast >= 80, { slow_ms: slow, fast_ms: fast, 差: slow - fast })
  c.measure('中央値 /slow / /fast', `${slow.toFixed(2)} ms / ${fast.toFixed(2)} ms`)
}
