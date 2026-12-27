// A local server for the repository and a Chrome to open it in.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, normalize, join } from 'node:path'
import { chromium } from 'playwright-core'
import { root } from './tools.mjs'
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css', '.vtt': 'text/vtt', '.csv': 'text/csv', '.mp4': 'video/mp4', '.webm': 'video/webm' }
export function serve(port = 0) {
  const s = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
    try {
      if (path.includes('..') || /^\/(\.git|\.tools(?!\/models\/)|tmp)/.test(path)) throw 0
      const body = await readFile(join(root, path.endsWith('/') ? path + 'index.html' : path))
      // Cross-origin isolation, for shared memory.
      res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'service-worker-allowed': '/', 'cache-control': 'no-store' })
      res.end(body)
    } catch { res.writeHead(404).end() }
  })
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok(s)))
}
export async function chrome(c, opt = {}) {
  const server = await serve()
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--autoplay-policy=no-user-gesture-required', ...(opt.args ?? [])] })
  c.cleanup(() => server.close()); c.cleanup(() => browser.close())
  c.env.browser = `Chrome ${browser.version()} headless`
  return { browser, base, server }
}
// Opens web/item.html for one item, waits for its result object, and hands back the page too.
export async function item(c, id, opt = {}) {
  const { browser, base, server } = await chrome(c, opt)
  const context = await browser.newContext(opt.context)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto(`${base}/web/item.html?id=${id}`)
  await page.waitForFunction(() => window.result !== undefined, null, { timeout: opt.timeout ?? 60000 })
  const r = await page.evaluate(() => window.result)
  if (r?.error || errors.length) throw new Error([r?.error, ...errors].filter(Boolean).join('\n'))
  return { r, page, context, browser, base, server }
}
