import { envoy, upstream } from '../lib/envoy.mjs'
export default async c => {
  const api = await upstream(c, (req, res) => { res.statusCode = 201; res.end('stored') })
  const proxy = await envoy(c, { plugin: 'json-only', clusters: { api: api.port } })
  const post = (type, body) => fetch(`${proxy.url}/posts`, { method: 'POST', body, headers: type === null ? {} : { 'content-type': type } })
  const json = ['application/json', 'application/json; charset=utf-8', 'APPLICATION/JSON', 'application/problem+json']
  for (const [i, type] of json.entries()) {
    const body = JSON.stringify({ n: i }), r = await post(type, body)
    c.equal(`${type} は模擬サーバーに届く`, [r.status, await r.text(), api.seen.length, api.seen.at(-1)?.body], [201, 'stored', i + 1, body])
  }
  const other = ['text/plain', 'text/plain; note=application/json', 'application/jsonp', 'application/x-www-form-urlencoded', '']
  for (const type of other) {
    const r = await post(type, 'これはテキスト'), said = await r.text()
    c.equal(`${type || '空の Content-Type'} には 415 が返り、受信件数は ${json.length} のまま`, [r.status, api.seen.length], [415, json.length])
    c.ok('415 の本文は Envoy のフィルターが書いたもの', said.includes('application/json だけを受け付けます'), said)
  }
}
