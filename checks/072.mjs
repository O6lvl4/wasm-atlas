import { workers } from '../lib/workers.mjs'
export default async c => {
  const site = await workers(c, 'native/edge/workers/pages.mjs', ['build/edge/cachekey.wasm', 'build/edge/cachekey.js'])
  c.env.cache = 'caches.default。保存先は miniflare の実装'
  const get = async (url, lang) => { const r = await site.get('https://www.example.com' + url, { headers: lang ? { 'accept-language': lang } : {} }); return { cache: r.headers.get('x-cache'), key: r.headers.get('x-cache-key'), body: await r.text() } }
  const first = await get('/guide?page=2&lang=ja')
  c.equal('最初の 1 回はキャッシュにない', first.cache, 'MISS')
  for (const url of ['/guide?page=2&lang=ja&utm_source=x&utm_medium=social', '/guide?utm_campaign=%E5%86%AC&page=2&lang=ja', '/guide?gclid=abc123&lang=ja&page=2', '/guide?page=2&fbclid=z&lang=ja#top'])
    c.equal(`計測値だけ異なる ${url} は同じキーになり、同じページが返る`, await get(url), { ...first, cache: 'HIT' })
  const en = await get('/guide?page=2&lang=en'), fr = await get('/guide?page=2', 'fr-CA,fr;q=0.9,en;q=0.5')
  c.equal('言語が違えば別のキーで、別のページが作られる', [en.cache, fr.cache, new Set([first.key, en.key, fr.key]).size, en.body.includes('Hello'), fr.body.includes('Bonjour')], ['MISS', 'MISS', 3, true, true])
  c.equal('言語ごとのページは取り違えない', [(await get('/guide?page=2&lang=en&utm_source=a')).body, (await get('/guide?page=2&lang=fr&gclid=1')).body, (await get('/guide?page=2&lang=ja')).body], [en.body, fr.body, first.body])
  const page3 = await get('/guide?page=3&lang=ja')
  c.ok('計測用でないパラメータが違えば別のキー', page3.cache === 'MISS' && page3.key !== first.key, page3.key)
  c.equal('名前が似ているだけのパラメータは落とさない', (await get('/guide?page=2&lang=ja&utmost=1')).cache, 'MISS')
  c.measure('キー', first.key)
}
