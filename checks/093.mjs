import { envoy, upstream } from '../lib/envoy.mjs'
import { sleep } from '../lib/tools.mjs'
export default async c => {
  const doc = { place: '東京', now: { value: 68, unit: '°F' }, water: { value: 14, unit: '°F' }, wind: { value: 3, unit: 'm/s' } }
  const raw = Buffer.from(JSON.stringify(doc))
  // cut: where the second piece starts. The reader below shows that two pieces really arrive.
  let cut = 0
  const api = await upstream(c, async (req, res) => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/length') { res.setHeader('content-length', raw.length); res.write(raw.subarray(0, cut)); await sleep(60); res.end(raw.subarray(cut)); return }
    res.write(raw.subarray(0, cut)); await sleep(60); res.end(raw.subarray(cut))
  })
  const proxy = await envoy(c, { plugin: 'celsius', clusters: { api: api.port } })
  const pieces = async url => { const out = []; for await (const p of (await fetch(url)).body) out.push(Buffer.from(p)); return out }
  const digits = raw.indexOf('68') + 1, degree = raw.indexOf(Buffer.from('°')) + 1
  const want = { place: '東京', now: { value: 20, unit: '℃' }, water: { value: -10, unit: '℃' }, wind: { value: 3, unit: 'm/s' } }
  for (const [what, at] of [['「6」と「8」の間', digits], ['「°」の 2 バイトの間', degree], ['先頭の 1 バイト', 1]]) {
    cut = at
    c.equal(`${what}で切れて 2 つに分かれて届いている`, (await pieces(api.url)).map(p => p.length), [at, raw.length - at])
    for (const path of ['/', '/length']) {
      const r = await fetch(proxy.url + path), text = await r.text()
      let got; try { got = JSON.parse(text) } catch (e) { got = `${e}: ${text}` }
      c.equal(`${what}で切れた応答（${path === '/' ? '分割転送' : 'Content-Length つき'}）が JSON として読め、68°F が 20℃ になる`, got, want)
    }
  }
}
