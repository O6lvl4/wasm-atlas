import { writeFileSync } from 'node:fs'
import { ros } from '../ros/run.mjs'
import { at, must, wasmtime } from '../lib/tools.mjs'
export default async c => {
  const r = ros(c, 85), n = r.distances.length
  c.equal('同じ記録が両方のモジュールに届いた', [r.bag.messages, r.old?.length, r.new?.length], [n, n, n])
  const input = r.old.map((o, i) => [o[0], o[3], o[1], r.new[i][1]].join(' ')).join('\n')
  c.equal('フレームの時刻と距離は新旧で同じ', r.new.map(f => [f[0], f[3]]), r.old.map(f => [f[0], f[3]]))
  const report = mode => must(wasmtime, ['run', 'build/robot_report.wasm', mode], { input }).text
  const lines = report('compare').trim().split('\n')
  // Worked out here from the recorded distances alone: the old one stops at 0.5 m, the new one at 0.8 m.
  const want = r.distances.flatMap((d, i) => d > 0.5 && d <= 0.8 ? [`${2000e9 + i * 5e7} +${(i * 0.05).toFixed(3)}s distance ${d.toFixed(3)}`] : [])
  c.equal('判断が分かれるのは 0.5 m 超 0.8 m 以下のフレームだけで、時刻がつく', lines.map(l => l.split(' old ')[0]), want)
  const at07 = lines.filter(l => l.includes('distance 0.700'))
  c.ok('前方 0.7 m（5 フレーム）では、停止閾値 0.5 m は進み、0.8 m は止まる', at07.length === 5 && at07.every(l => l.endsWith('old 0.200 new 0.000 old goes, new stops')), at07)
  const svg = report('compare-svg')
  c.equal('図で、分かれた時刻に印がつく', svg.split('fill="#ffe08a"').length - 1, want.length)
  writeFileSync(at('evidence/085-compare.svg'), svg)
  c.measure('0.7 m での差（最初のフレーム）', at07[0])
  c.measure('指令が分かれた場面', `${lines.length} / ${n} フレーム（evidence/085-compare.svg）`)
}
