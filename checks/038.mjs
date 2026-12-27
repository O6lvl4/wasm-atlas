import { readFileSync, existsSync } from 'node:fs'
import { iphone, missing } from '../apps/ios/device.mjs'
import { chrome } from '../lib/browser.mjs'
import { at, sh, wasmtime } from '../lib/tools.mjs'
export default async c => {
  // By hand: 渋谷 3×1200 + 2×150 = 3900 in two rows, 池袋 3900 in one, 新宿 10×150. Equal sums go by name.
  const want = '池袋\t1\t3900\n渋谷\t2\t3900\n新宿\t1\t1500\n'
  const d = await iphone(c, 38); if (!d) return c.block(missing)
  d.open('box')
  const r = await d.when(r => r.find(x => x.kind === 'box'), 120000), jspi = r.unsupported !== true
  if (jspi) { c.equal('iPhone の中の集計', [r.code, r.output, r.error], [0, want, '']); c.measure('起動から終わりまで', `${r.ms.toFixed(0)} ms`) }
  else {
    c.equal('JSPI のない iOS では未対応と表示', r.text, 'この iOS では未対応です')
    const seen = d.shot(); if (seen !== null) c.ok('画面にもそう出る', /未対応/.test(seen), seen.split('\n'))
  }
  if (d.real && jspi) return
  // Where there is JSPI the same page, kernel and program run: NautraKit's own files in Chrome, with the app's two
  // message handlers and its file scheme played by this check.
  const kit = at('build/ios/packages/checkouts/nautra-swift/Sources/NautraKit/Page')
  if (!existsSync(kit)) return c.block('JSPI のある iPhone（iOS 27 以降）')
  const { browser } = await chrome(c), page = await browser.newPage(), tar = readFileSync(at('build/app/data/box.tar'))
  const files = { 'box.html': 'text/html', 'box.mjs': 'text/javascript', 'nautra.mjs': 'text/javascript', 'sealed.mjs': 'text/javascript', 'shelf.mjs': 'text/javascript', 'kernel.wasm': 'application/wasm' }
  await page.route('http://box.test/**', route => {
    const u = new URL(route.request().url()), name = u.pathname.slice(1)
    if (name === 'config.json') return route.fulfill({ json: { arguments: ['/bin/sales'], environment: ['PATH=/usr/bin:/bin'], names: [], memoryMiB: 256, layers: [tar.length] } })
    if (name === 'layer') { const from = +u.searchParams.get('from'); return route.fulfill({ body: tar.subarray(from, from + +u.searchParams.get('count')) }) }
    return files[name] ? route.fulfill({ body: readFileSync(`${kit}/${name}`), contentType: files[name] }) : route.fulfill({ status: 404 })
  })
  await page.addInitScript(() => { window.said = []; window.webkit = { messageHandlers: { box: { postMessage: m => window.said.push(m) }, wire: { postMessage: () => Promise.reject('not allowed') } } } })
  // A name of our own is no secure context to Chrome, which the page does not need; JSPI is there regardless.
  await page.goto('http://box.test/box.html')
  await page.waitForFunction(() => said.some(m => ['up', 'fail', 'unsupported'].includes(m.t)), null, { timeout: 60000 })
  await page.evaluate(s => { give(s); finish() }, readFileSync(at('build/app/data/sales.csv')).toString('base64'))
  await page.waitForFunction(() => said.some(m => ['exit', 'fail'].includes(m.t)), null, { timeout: 60000 })
  const said = await page.evaluate(() => said), out = fd => Buffer.concat(said.filter(m => m.t === 'output' && m.fd === fd).map(m => Buffer.from(m.data, 'base64'))).toString()
  c.equal('JSPI のあるエンジンでの集計', [said.find(m => m.t === 'exit')?.code, out(1), said.filter(m => ['fail', 'kernel'].includes(m.t))], [0, want, []])
  c.equal('同じ Almide を Wasm にした結果とも一致', sh(wasmtime, ['run', at('build/box_sales.wasm')], { input: readFileSync(at('build/app/data/sales.csv')) }).text, want)
  c.substitute('JSPI 対応の iPhone（iOS 27 以降）の代わりに、NautraKit の同じページとカーネルを Chrome で動かした。未対応の表示は iOS 26.5 のシミュレーター')
}
