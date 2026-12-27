import { iphone, missing } from '../apps/ios/device.mjs'
export default async c => {
  const d = await iphone(c, 37); if (!d) return c.block(missing)
  if (!process.env.ATLAS_IPHONE) c.substitute('iPhone の代わりに iOS シミュレーター')
  d.open('slip.html')
  await d.when(r => r.find(x => x.kind === 'ready'))
  const step = async n => { d.put('step', String(n)); return d.when(r => r.find(x => x.kind === 'step' && x.step === n)) }
  const screen = want => { const t = d.shot(); if (t !== null) c.ok(`画面のカードに ${want.join(' と ')}`, want.every(w => t.replace(/[\s,]/g, '').replaceAll('￥', '¥').includes(w)), t.split('\n').filter(l => /[¥￥\d]/.test(l))) }
  const card = s => [s.shown.slip, s.shown.net, s.shown.tax, s.shown.total]
  // By hand: りんご 3×158 = 474 at 8% → 37; 紙袋 2×55 = 110 at 10% → 11. Corrected to 5: 790 → 63.
  const a = await step(0); c.equal('最初の集計', card(a), ['S-1001', '¥584', '¥48', '¥632']); screen(['584', '632'])
  const b = await step(1); c.equal('同じ伝票の再集計で更新', card(b), ['S-1001', '¥900', '¥74', '¥974']); screen(['900', '974'])
  c.equal('ここまで断ったもの', b.refused, 0)
  const x = await step(2)
  c.equal('不正なメッセージ 13 件をすべて断った', x.refused, 13)
  c.equal('カードは元のまま', card(x), card(b)); screen(['S-1001', '974'])
  c.equal('アプリとページの誤り', d.reports().filter(r => r.kind === 'error'), [])
}
