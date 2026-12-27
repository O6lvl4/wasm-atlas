import { chrome } from '../lib/browser.mjs'
export default async c => {
  const { browser, base, server } = await chrome(c), context = await browser.newContext(), first = await context.newPage()
  await first.goto(`${base}/web/offline.html`); await first.waitForSelector('body[data-ready]'); await first.close()
  server.close(); server.closeAllConnections(); await context.setOffline(true)
  const tab = await context.newPage(); await tab.goto(`${base}/web/offline.html`); await tab.waitForFunction(() => document.getElementById('total').textContent)
  c.equal('通信を切った新しいタブで起動', await tab.textContent('#total'), '3960'); await tab.fill('#count', '7'); c.equal('再計算できる', await tab.textContent('#total'), '9240')
  c.ok('ほかの URL には届かない', await tab.evaluate(() => fetch('/atlas/items.json').then(() => false, () => true)))
}
