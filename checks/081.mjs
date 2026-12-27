import { writeFileSync } from 'node:fs'
import { ros } from '../ros/run.mjs'
import { at, must, wasmtime } from '../lib/tools.mjs'
export default async c => {
  const { straight, square } = ros(c, 81)
  const [t, x, y, v, w] = [0, 1, 2, 3, 4]
  const moving = straight.filter(o => o[v] !== 0)
  c.ok('直進指令は毎秒 1 m だけ', moving.length > 0 && moving.every(o => o[v] === 1 && o[w] === 0), [...new Set(moving.map(o => o[v]))])
  const given = (straight.find(o => o[t] > moving.at(-1)[t])[t] - moving[0][t]) / 1e9
  c.ok('指令が続いたのは仮想時間で 2 秒（±0.05 秒）', Math.abs(given - 2) <= 0.05, given)
  const a = straight[0], b = straight.at(-1), d = Math.hypot(b[x] - a[x], b[y] - a[y])
  c.ok('移動距離が 2 m ± 5 cm', Math.abs(d - 2) <= 0.05, d)
  c.ok('最後は止まっている', b[v] === 0 && straight.at(-20)[x] === b[x], b[x])
  const e = square.at(-1), turned = square.reduce((s, o, i) => s + (i ? o[w] * (o[t] - square[i - 1][t]) / 1e9 : 0), 0)
  c.ok('旋回: 1 m の正方形を回って出発点に戻る（±10 cm）', Math.hypot(e[x], e[y]) <= 0.1, [e[x], e[y]])
  c.ok('旋回: 角が (1, 0) (1, 1) (0, 1) を通る（±10 cm）', [[1, 0], [1, 1], [0, 1]].every(p => square.some(o => Math.hypot(o[x] - p[0], o[y] - p[1]) <= 0.1)))
  c.measure('直進の移動距離 / 指令の長さ', `${d.toFixed(3)} m / ${given.toFixed(2)} s`)
  c.measure('正方形の 1 周で回った角度', `${(turned * 180 / Math.PI).toFixed(1)}°`)
  c.measure('仮想ロボット', '質量も滑りもない点。/cmd_vel を 10 ms ごとに積分して /clock と /odom を出す（kernels/robot_sim.almd）')
  // The path, drawn by kernels/robot_report.almd.
  const svg = must(wasmtime, ['run', 'build/robot_report.wasm', 'track'], { input: square.map(o => `${o[x]} ${o[y]}`).join('\n') }).text
  c.ok('軌跡の図を描ける', svg.startsWith('<svg') && svg.includes('<polyline'), 'evidence/081-track.svg')
  writeFileSync(at('evidence/081-track.svg'), svg)
}
