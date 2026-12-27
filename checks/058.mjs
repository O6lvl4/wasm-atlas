import { ready, underLinux, underNautra } from '../infra/linux.mjs'
import { tmp, sha } from '../lib/tools.mjs'
import { writeFileSync } from 'node:fs'
const script = `
import collections, csv, decimal, hashlib, io, json, math, platform, re, sqlite3, struct, sys, unicodedata, zlib
rows = [{"id": i, "v": (i * 7919) % 1009, "g": "abc"[i % 3]} for i in range(2000)]
db = sqlite3.connect(":memory:")
db.execute("create table t(id integer, v integer, g text)")
db.executemany("insert into t values(:id, :v, :g)", rows)
text = unicodedata.normalize("NFKC", "Ｗａｓｍ と ｶﾀｶﾅ") * 50
print(json.dumps({
  "machine": platform.machine(), "python": platform.python_version(), "stdin": sys.stdin.read(),
  "sql": db.execute("select g, count(*), sum(v), avg(v) from t group by g order by g").fetchall(),
  "words": collections.Counter(re.findall(r"\\w+", text)).most_common(),
  "float": [math.sin(1e3), math.exp(-1.5), math.fsum(x["v"] / 7 for x in rows), 0.1 + 0.2],
  "big": str(3 ** 400), "decimal": str(decimal.Decimal(1) / 7),
  "sha": hashlib.sha3_256(json.dumps(rows).encode()).hexdigest(), "crc": zlib.crc32(zlib.compress(text.encode(), 9)),
  "pack": struct.pack("<dq", math.pi, -5).hex(),
}, ensure_ascii=False))
sys.exit(5)
`
export default async c => {
  ready(c)
  const dir = tmp(c, '058')
  writeFileSync(`${dir}/report.py`, script)
  const a = underLinux(['python3', '/work/report.py'], { dir, input: '入力\n' }), b = underNautra(['python3', '/work/report.py'], { dir, input: '入力\n' })
  const got = JSON.parse(a.text)
  c.equal('実機は arm64 の Linux', got.machine, 'aarch64')
  c.equal('同じ JSON（バイト単位）', sha(b.out), sha(a.out))
  c.equal('終了コードも同じ', [a.code, b.code], [5, 5])
  // Two values that need neither machine to be known.
  c.equal('JSON の中身が正しい', [got.big, got.sql.map(r => r[1]), got.stdin], [String(3n ** 400n), [667, 667, 666], '入力\n'])
  c.measure('Python', got.python)
  c.measure('所要時間 nautra / Linux', `${b.ms.toFixed(0)} ms / ${a.ms.toFixed(0)} ms（コンテナの起動を含む）`)
}
