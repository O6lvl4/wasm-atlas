import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 19)
  for (const x of r.cases) c.ok(`${x.w}×${x.h}（${x.elements} 要素）の最大絶対誤差が 0.00001 以下`, x.worst <= 1e-5 && x.elements === x.w * x.h * 3, x.worst)
  c.ok('Almide の逐次版とも差が 0.00001 以下', r.cases.every(x => x.almide <= 1e-5), r.cases.map(x => x.almide))
}
