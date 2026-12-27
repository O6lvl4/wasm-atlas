import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 7); c.env.gpu = r.gpu
  c.ok('CPU 版との差が各色で 1 以内', r.max_difference <= 1, r.max_difference)
  c.equal('GPU のエラーなし', r.errors, [])
  c.measure('CPU（Almide）', `${r.cpu_ms.toFixed(2)} ms`); c.measure('GPU（転送と読み戻し込み）', `${r.gpu_with_transfer_ms.toFixed(2)} ms`)
}
