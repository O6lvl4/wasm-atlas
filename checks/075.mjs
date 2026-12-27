import { readFileSync } from 'node:fs'
import { at, sha } from '../lib/tools.mjs'
import { compute } from '../lib/fastly.mjs'
import { workers } from '../lib/workers.mjs'
export default async c => {
  const cloudflare = await workers(c, 'native/edge/workers/redirect.mjs', ['build/edge/redirect.wasm', 'build/edge/redirect.js'])
  const fastly = await compute(c, 'build/edge/redirect_fastly.wasm')
  c.env.fastly_module_sha256 = sha(readFileSync(at('build/edge/redirect_fastly.wasm')))
  const w = 'http://www.example.com'
  const cases = [
    ['http://example.com/', 301, `${w}/`], ['http://example.com/about?x=1', 301, `${w}/about?x=1`], [`${w}/`, 200, null], [`${w}/about`, 200, null],
    [`${w}/about.html`, 301, `${w}/about`], [`${w}/contact-us?ref=a&b=2`, 301, `${w}/contact?ref=a&b=2`], [`${w}/blog/2019/03/hello`, 301, `${w}/articles/hello`],
    [`${w}/blog/2019/03/hello/?p=1`, 301, `${w}/articles/hello?p=1`], ['http://example.com/blog/2020/11/news', 301, `${w}/articles/news`], [`${w}/blog/about/us/team`, 200, null],
    [`${w}/beta`, 410, null], [`${w}/campaign-2019/`, 410, null], [`${w}/tmp/report`, 302, `${w}/maintenance`], [`${w}/docs/`, 301, `${w}/docs`],
    [`${w}/docs/index.html`, 301, `${w}/docs/`], [`${w}/%E4%BC%9A%E7%A4%BE%E6%A6%82%E8%A6%81`, 301, `${w}/about`], ['http://shop.example.com/cart', 200, null],
    ['http://shop.example.com/cart/', 301, 'http://shop.example.com/cart'], [`${w}/search?q=a%20b`, 200, null], [`${w}/articles/hello?utm_source=x`, 200, null]]
  c.equal('URL は 20 件', new Set(cases.map(x => x[0])).size, 20)
  for (const [url, status, location] of cases) {
    const a = await cloudflare.get(url), b = await fastly.send(url)
    c.equal(`${url} は両方で ${status}${location ? ' ' + location : ''}`, [[a.status, a.headers.get('location')], [b.status, b.location]], [[status, location], [status, location]])
  }
  c.substitute('Cloudflare と Fastly の配信網の代わりに、それぞれの公式のローカル実行環境 workerd と Viceroy')
}
