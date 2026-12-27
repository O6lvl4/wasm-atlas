import { envoy, upstream } from '../lib/envoy.mjs'
export default async c => {
  const version = '1.2.0'
  const api = await upstream(c, (req, res) => { res.setHeader('content-type', 'application/json'); res.end('{"ok":true}') })
  const proxy = await envoy(c, { plugin: `version ${version}`, clusters: { api: api.port } })
  const direct = await fetch(`${api.url}/items`), through = await fetch(`${proxy.url}/items`)
  c.equal('Envoy を通した応答に、設定した版が付く', through.headers.get('x-atlas-filter'), version)
  c.equal('API を直接呼んだ応答には付かない', direct.headers.get('x-atlas-filter'), null)
  c.equal('本文はどちらも同じ', [await through.text(), await direct.text()], ['{"ok":true}', '{"ok":true}'])
  // An upstream that claims a version of its own does not get past the filter.
  const liar = await upstream(c, (req, res) => { res.setHeader('x-atlas-filter', '9.9.9'); res.end('x') })
  const other = await envoy(c, { plugin: `version ${version}`, clusters: { api: liar.port } })
  c.equal('API が別の版を名乗っても、フィルターの版 1 つだけになる', (await fetch(other.url)).headers.get('x-atlas-filter'), version)
}
