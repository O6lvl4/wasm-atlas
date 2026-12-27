import { android, missing } from '../apps/android/device.mjs'
import { recorded } from '../apps/tv/record.mjs'
// The files say 2–4 s, 11–13 s and 23–25 s at 25 fps; on this film they start 25025/24000 later plus 0.5 s:
// 2.585–4.671, 11.970–14.055, 24.482–26.568. At 26.3 s nothing shows if either the rate or the offset is forgotten.
const want = [[3.2, 'はじめに', 'Introduction'], [12.6, '配置を決める', 'Layout'], [26.3, 'おわり', 'The end']]
const seeks = r => r.filter(x => x.kind === 'seek')
function works(c, who, r) {
  const p = r.find(x => x.kind === 'player'), s = seeks(r)
  c.equal(`${who}: ページの誤り`, r.filter(x => x.kind === 'error'), [])
  c.ok(`${who}: 30 秒の試験動画を開けた`, p && Math.abs(p.duration - 30) < 0.2, p)
  c.equal(`${who}: 3 か所の日本語`, s.slice(0, 3).map(s => [s.wanted, ...s.cues]), want.map(w => [w[0], w[1]]))
  c.equal(`${who}: 切り替えて英語`, s.slice(3, 6).map(s => [s.wanted, ...s.cues]), want.map(w => [w[0], w[2]]))
  c.ok(`${who}: 切では出ない`, s.length >= 9 && s.slice(6, 9).every(s => s.cues.length === 0))
  c.ok(`${who}: 動画がその位置にある`, s.every(s => Math.abs(s.at - s.wanted) < 0.11), s.map(s => s.at))
  c.equal(`${who}: ボタンの表示`, s.filter((_, i) => i % 3 === 0).slice(0, 3).map(s => s.button), ['字幕: 日本語', '字幕: English', '字幕: 切'])
}
function dead(c, who, r) {
  const p = r.find(x => x.kind === 'player')
  c.ok(`${who}: 非対応機では切替が無効`, p?.supported === false && p.disabled === true && p.button === '字幕: 非対応' && seeks(r).every(s => s.button === '字幕: 非対応' && s.cues.length === 0), p)
}
export default async c => {
  // Real TVs first (node scripts/devices.mjs serve): one that can, one that cannot.
  const real = recorded(35).map(d => ({ name: d.name, r: d.reports, can: d.reports.find(x => x.kind === 'player')?.supported })), can = real.find(d => d.can === true), cannot = real.find(d => d.can === false)
  if (can) works(c, can.name, can.r); if (cannot) dead(c, cannot.name, cannot.r)
  if (can && cannot) return
  const d = await android(c); if (!d) return c.block(missing)
  if (!can) {
    await d.open('subtitles.html?demo&blob'); works(c, 'Android TV', await d.when(r => (r.some(x => x.kind === 'error') || seeks(r).length >= 9) && r, 120000))
    if (!d.real) c.substitute('対応 TV の代わりに Android TV 16 のエミュレーター')
  }
  if (!cannot) {
    // The same page told that there is no TextTrack.
    await d.open('subtitles.html?demo&blob&without=texttrack'); dead(c, 'TextTrack を無いことにした同じページ', await d.when(r => seeks(r).length >= 9 && r, 120000))
    c.substitute('非対応機の代わりに TextTrack がないことにした同じページ')
  }
}
