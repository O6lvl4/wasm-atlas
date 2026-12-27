import { item } from '../lib/browser.mjs'
import { must, sha, wasmtime } from '../lib/tools.mjs'
export default async c => {
  const { r } = await item(c, 11)
  c.equal('どの画素もちょうど1回だけ塗られる（共有辺の欠けも重なりもない）', r.painted_times, { 1: 320 * 240 })
  c.equal('辺が画素の中心を通る格子でも、ちょうど1回ずつ', r.on_centres, { 1: 3600 })
  c.equal('CLI の RGBA とブラウザの RGBA が一致', r.digest, sha(must(wasmtime, ['run', 'build/graphics.wasm']).out))
  c.measure('三角形', r.triangles)
}
