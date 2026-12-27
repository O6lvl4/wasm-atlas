import { existsSync, readFileSync } from 'node:fs'
import { recorder } from '../apps/tv/record.mjs'
import { chrome } from '../lib/browser.mjs'
import { at, sha } from '../lib/tools.mjs'
const read = f => readFileSync(at(`fixtures/ci/forms/${f}.csv`), 'utf8')
// By hand, from fixtures/ci/forms: 2×15000 = 30000, 3×2480 = 7440; 120×35 = 4200.
const invoice = { title: '請求書', rows: [['宛先', '株式会社みどり'], ['支払期限', '2026-04-30'], ['備考', '振込手数料はご負担ください'], ['点検作業 × 2', '¥30,000'], ['部品 × 3', '¥7,440'], ['合計', '¥37,440']] }
const delivery = { title: '納品書', rows: [['宛先', '青空商店'], ['配送先', '横浜倉庫'], ['ばね × 120', '¥4,200'], ['合計', '¥4,200']] }
function judge(c, who, reports) {
  const f = reports.filter(r => r.kind === 'form'), order = [delivery, invoice, delivery, invoice]
  c.equal(`${who}: ページの誤り`, reports.filter(r => r.kind === 'error'), [])
  c.equal(`${who}: 2 種類を交互に 4 回`, f.map(x => ({ title: x.title, rows: x.rows })), order)
  // Every value of the other form that this one does not have as well must be gone from the page's text.
  const words = x => [x.title, ...x.rows.flat()]
  const left = f.flatMap((x, i) => { const other = order[i] === invoice ? delivery : invoice; return words(other).filter(w => !words(order[i]).includes(w) && x.text.includes(w)).map(w => [i, w]) })
  c.equal(`${who}: 前の帳票の値の残り`, left, [])
}
export default async c => {
  const f = at('evidence/ci/windows-x64.json'), r = existsSync(f) && JSON.parse(readFileSync(f)).webview2
  if (r) {
    c.env.windows = `WebView2 ${r.webview2} / .NET ${r.dotnet}`
    c.ok('Windows のアプリが最後まで動いた', !r.failure && r.webview2, r.failure ?? r.webview2)
    c.equal('Windows の .wasm が同じファイル', r.wasm, sha(readFileSync(at('build/desk.wasm'))))
    return judge(c, 'WebView2', r.reports)
  }
  // Until a Windows machine has run apps/windows, the page alone, in the engine WebView2 is made of.
  const { browser } = await chrome(c), page = await browser.newPage(), s = await recorder(); c.cleanup(s.close)
  await page.goto(`${s.base}/form.html`); await page.waitForFunction(() => window.reports?.length)
  for (const k of ['delivery', 'invoice', 'delivery', 'invoice']) await page.evaluate(t => open_form(t), read(k))
  judge(c, 'ページだけ（Chrome）', await page.evaluate(() => window.reports))
  c.block('WebView2 のある Windows（CI のワークフロー platforms）')
}
