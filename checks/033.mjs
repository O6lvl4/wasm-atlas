import { recorder, engine, open, recorded } from '../apps/tv/record.mjs'
function judge(c, who, reports) {
  const os = reports.find(r => r.kind === 'os'), draws = reports.filter(r => r.kind === 'draw')
  c.ok(`${who}: OS とエンジンの記録`, os?.engine.includes('Chrome/') && os.os, os)
  c.ok(`${who}: 時刻変更が 3 回以上`, draws.length >= 4, draws.length)
  for (const d of draws) {
    const clash = []
    for (const a of d.boxes) for (const b of d.boxes) if (a.id < b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) clash.push([a.id, b.id])
    c.equal(`${who}: ${d.what}: 重なる枠`, clash, [])
    // Each event has its own colour; a box that something covers, or a box left over from before, changes the count.
    c.ok(`${who}: ${d.what}: 画面の画素が枠の面積と一致`, d.boxes.length === 8 && d.boxes.every(b => b.pixels === b.w * b.h && b.w > 0), d.boxes.map(b => [b.id, b.w * b.h, b.pixels]))
    const px = t => Math.floor((t - 540) * 1920 / 540)
    c.ok(`${who}: ${d.what}: 枠の左右が時刻どおり`, d.events.every(e => { const b = d.boxes.find(b => b.id === e.id); return b.x === px(e.start) && b.x + b.w === px(e.end) }))
  }
  c.ok(`${who}: 変更が反映`, JSON.stringify(draws.at(-1).events) !== JSON.stringify(draws[0].events))
}
export default async c => {
  const real = recorded(33).filter(d => d.reports.some(r => /webOS|Web0S/.test(r.os ?? '')))
  for (const d of real) judge(c, d.name, d.reports)
  if (real.length) return
  const e = engine(87); if (!e.there) return c.block('webOS TV。代わりの Chromium 87 も手元にない（node scripts/devices.mjs engines）')
  const s = await recorder(); c.cleanup(s.close)
  open(c, e, `${s.base}/schedule.html?demo&item=33&record=sub`, 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4272.0 Safari/537.36 WebAppManager')
  await s.when(r => r.filter(x => x.data.kind === 'draw').length >= 4, 90000)
  judge(c, 'Chromium 87', s.reports.map(r => r.data)); c.env.engine = s.reports[0].data.engine
  c.substitute('webOS TV の代わりに、webOS 22 と同じ版の Chromium 87。OS 版は記録できていない。LG のシミュレーターは配布に使用許諾への同意が要るので取得していない')
}
