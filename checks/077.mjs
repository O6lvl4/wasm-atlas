import { board, standIn } from '../firmware/board.mjs'
// What the LED must do in one round, in ms: on, off, on, off, on, off.
const pattern = [100, 200, 100, 200, 600, 600], rounds = 5
export default async c => {
  const b = await board(c)
  if (b.real) { c.equal('blink がエラーなく終わる', (await b.con.ask(`call blink blink ${rounds}`, 60000)).filter(l => l.startsWith('error')), []); return c.block('LD1（緑）が「短・短・長」を 5 回繰り返すのを人が見て確かめること') }
  c.substitute(standIn + '（LED は PB0 の変化を仮想時刻つきで記録）')
  const before = b.leds().length
  c.equal('blink がエラーなく終わる', (await b.con.ask(`call blink blink ${rounds}`, 60000)).filter(l => l.startsWith('error')), [])
  await b.con.ask('up')
  const ev = b.leds().slice(before)
  c.equal('点灯と消灯が交互に、1 回につき 3 度ずつ', ev.map(e => e[0]), Array.from({ length: rounds * 6 }, (_, i) => i % 2 ? 0 : 1))
  // The last off period has no edge after it.
  const gaps = ev.slice(1).map((e, i) => e[1] - ev[i][1])
  const off = gaps.map((g, i) => g - pattern[i % 6])
  c.ok('長さが 短 100 ms・短 100 ms・長 600 ms（各 ±5 ms）', gaps.length === rounds * 6 - 1 && off.every(d => Math.abs(d) <= 5), gaps.map(g => +g.toFixed(1)))
  const on = gaps.filter((_, i) => i % 2 === 0)
  c.equal('短い点滅 2 回と長い点滅 1 回を 5 回繰り返す', on.map(g => g > 300 ? '長' : '短').join(''), '短短長'.repeat(rounds))
  c.measure('点灯時間の最大のずれ', `${Math.max(...off.map(Math.abs)).toFixed(2)} ms`)
}
