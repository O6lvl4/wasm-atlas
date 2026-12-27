import { item } from '../lib/browser.mjs'
export default async c => {
  c.substitute('対応ヘッドセットの代わりに WebXR エミュレーター（IWER の Quest 3）'); const { r } = await item(c, 46), sub = (a, b) => a.map((x, i) => x - b[i])
  c.ok('立体視の2つの視点で 15 ノードを描いた', r.nodes === 15 && r.out.every(o => o.views.length === 2))
  const base = r.out[0].views[0].seen; let relative = 0, follows = 0
  for (const o of r.out) for (const w of o.views) { w.seen.forEach((p, i) => relative = Math.max(relative, ...sub(sub(p, w.seen[0]), sub(base[i], base[0])).map(Math.abs))); const w0 = r.world[0]; follows = Math.max(follows, Math.abs(w.seen[0][0] - (w0.x - w.at.x))) }
  c.ok('視点を左右に移してもノード同士の相対位置が同じ', relative < 1e-5, relative); c.ok('視点の移動はそのまま見え方に出る', follows < 1e-5 && Math.abs(r.out[1].views[0].at.x - r.out[2].views[0].at.x) > 0.7, follows)
}
