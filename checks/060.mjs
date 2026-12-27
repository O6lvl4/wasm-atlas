import { ready, underNautra } from '../infra/linux.mjs'
import { median, ms } from '../lib/check.mjs'
// "born" is drawn before stdin is read, so one kept guest gives one value and a normal start gives a new one each time.
const script = `import sys, os, json, uuid
born = uuid.uuid4().hex
n = int(sys.stdin.read())
left = os.path.exists("/tmp/left")
open("/tmp/left", "w").write(str(n))
print(json.dumps({"born": born, "left": left, "wrote": open("/tmp/left").read(), "sum": sum(range(n))}))`
export default async c => {
  ready(c)
  const run = (n, warm) => { const r = underNautra(['python3', '-c', script], { input: String(n), warm }); if (r.code) throw new Error(r.err); return { ...JSON.parse(r.text), ms: r.ms, err: r.err } }
  const first = run(1, true)
  const warm = [], normal = []
  for (let i = 0; i < 20; i++) { warm.push(run(1000 + i, true)); normal.push(run(1000 + i, false)) }
  c.ok('一時ファイルは書けている', [first, ...warm].every(r => r.wrote !== ''), first.wrote)
  c.equal('初回の一時ファイルが次回以降の 20 回に残らない', [first, ...warm].filter(r => r.left).length, 0)
  c.equal('毎回の入力で計算している', warm.map(r => r.sum), Array.from({ length: 20 }, (_, i) => (1000 + i) * (999 + i) / 2))
  c.equal('Warm は同じ状態から始まっている（入力を待つ前の乱数が 1 種類）', new Set(warm.map(r => r.born)).size, 1)
  c.equal('通常起動は毎回初めから始まっている', new Set(normal.map(r => r.born)).size, 20)
  const t = rs => rs.map(r => r.ms), show = xs => `中央値 ${ms(median(xs))}（最小 ${ms(Math.min(...xs))}、最大 ${ms(Math.max(...xs))}）`
  c.ok('各 20 回の所要時間を比べられる', median(t(warm)) < median(t(normal)), { warm: t(warm).map(Math.round), normal: t(normal).map(Math.round) })
  c.measure('Warm 20 回', show(t(warm)))
  c.measure('通常起動 20 回', show(t(normal)))
}
