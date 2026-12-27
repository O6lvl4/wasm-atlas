import { item } from '../lib/browser.mjs'
export default async c => {
  const { page } = await item(c, 26), text = () => page.evaluate(() => ['l0', 'l1', 'l2', 'net', 'tax', 'total'].map(i => +document.getElementById(i).textContent))
  c.equal('最初の明細と合計', await text(), [2560, 3450, 1500, 7510, 751, 8261])
  const box = page.locator('input[data-k="1"]'); await box.click(); await page.evaluate(() => window.el = document.activeElement); await page.keyboard.press('End'); await page.keyboard.press('Backspace'); await page.keyboard.type('12', { delay: 20 })
  c.equal('数量を 12 にした明細と合計', await text(), [2560, 41400, 1500, 45460, 4546, 50006])
  c.equal('入力欄は同じ要素のままで、フォーカスと入力位置も残る', await page.evaluate(() => [document.activeElement === window.el, window.el.isConnected, window.el.value, window.el.selectionStart]), [true, true, '12', 2])
}
