import { iphone, missing } from '../apps/ios/device.mjs'
export default async c => {
  const d = await iphone(c, 36); if (!d) return c.block(missing)
  d.open('print.html')
  const r = await d.when(r => r.find(x => x.kind === 'print' || x.kind === 'error'))
  // By hand: pixels / 300 × 25.4 mm. turned.jpg is stored 4032×3024 with EXIF orientation 6, so it is upright 3024×4032.
  const want = { 'portrait.jpg': [3024, 4032, 256.032, 341.376, 'A4'], 'landscape.jpg': [4032, 3024, 341.376, 256.032, 'A4'], 'turned.jpg': [3024, 4032, 256.032, 341.376, 'A4'],
    'small.jpg': [1200, 1800, 101.6, 152.4, 'L判'], 'small-swapped.jpg': [1800, 1200, 152.4, 101.6, 'L判'], 'tiny.jpg': [1000, 1000, 84.667, 84.667, 'なし'] }
  c.equal('正解表と一致', Object.fromEntries((r.rows ?? []).map(p => [p.name, [p.w, p.h, p.wide_um / 1000, p.high_um / 1000, p.paper]])), want)
  c.equal('画面の表', r.shown?.slice(0, 2).map(x => x[1]), ['3024×4032 → 256.0×341.4 mm（A4）', '4032×3024 → 341.4×256.0 mm（A4）'])
  c.equal('外へは出られない状態で動いた', r.outside, 'unreachable')
  c.env.engine = r.engine
  if (d.real) c.equal('機内モード（通信なし）', r.online, false)
  else c.substitute('機内モードの iPhone の代わりに iOS シミュレーター。機内モードがないので、WebKit の規則で http と https をすべて止めて動かした')
}
