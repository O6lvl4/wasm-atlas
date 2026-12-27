import { simulator, there } from '../apps/tizen/simulator.mjs'
import { at, until } from '../lib/tools.mjs'
export default async c => {
  if (!there()) return c.block('Samsung TV。代わりのシミュレーターも手元にない（node scripts/devices.mjs tizen-sim）')
  const { page, frame } = await simulator(c, at('build/tizen/index.html'))
  const reports = () => frame.evaluate(() => window.reports)
  const keys = (await reports()).find(r => r.kind === 'keys')
  c.ok('有効なキーを列挙', keys.supported.length > 0 && keys.supported.every(k => k.name && Number.isInteger(k.code)), keys.supported.map(k => `${k.name}=${k.code}`).join(' '))
  c.ok('使う専用キーを登録', keys.wanted.length > 0 && keys.refused.length === 0, { wanted: keys.wanted, refused: keys.refused })
  c.ok('画面に列挙を表示', (await frame.locator('#keys').textContent()).includes(`使えるキー ${keys.supported.length} 個`))
  // 20 channels of 16 programmes, 12 to a page, by hand.
  const all = Array.from({ length: 320 }, (_, i) => `番組 ${Math.floor(i / 16) + 1}-${i % 16 + 1}`), pages = 27
  await page.bringToFront(); await frame.evaluate(() => { document.body.tabIndex = 0; window.focus(); document.body.focus() })
  const press = async key => { const n = (await reports()).length; await page.keyboard.press(key); return until(async () => { const r = await reports(); return r.length > n && r.at(-1) }, 5000, 30) }
  const seen = [(await reports()).at(-1)]
  for (let i = 1; i < pages; i++) seen.push(await press(i % 2 ? 'ArrowRight' : 'ArrowDown'))
  c.equal('方向キーだけで進んだページ', seen.map(r => r.page), [...Array(pages).keys()])
  c.equal('全ページの番組が抜けなく出た', seen.flatMap(r => r.rows.map(x => x[2])), all)
  c.equal('端で止まる', (await press('ArrowRight')).page, pages - 1)
  for (let i = 0; i < pages - 1; i++) await press(i % 2 ? 'ArrowLeft' : 'ArrowUp')
  c.equal('方向キーだけで先頭に戻る', (await reports()).at(-1).page, 0)
  // A dedicated key, by the code the TV itself gave for it.
  const up = keys.supported.find(k => k.code === 427)
  if (up) { await frame.evaluate(code => document.body.dispatchEvent(new KeyboardEvent('keydown', { keyCode: code, bubbles: true })), up.code); c.equal(`専用キー ${up.name} でも進む`, (await reports()).at(-1).page, 1) }
  c.env.engine = keys.engine
  c.substitute('Samsung TV の実機とリモコンの代わりに、Samsung の Tizen TV Web Simulator とキーボードの方向キー')
}
