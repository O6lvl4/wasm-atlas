import { ready, underLinux, underNautra } from '../infra/linux.mjs'
export default async c => {
  ready(c)
  const words = Array.from({ length: 3000 }, (_, i) => ['kernel', 'wasm', 'pipe', 'arm64', 'fork', 'nautra', 'signal'][(i * i + 3 * i) % 7])
  const input = words.join('\n') + '\n'
  const count = {}
  for (const w of words) count[w] = (count[w] ?? 0) + 1
  const want = Object.keys(count).sort().map(w => `${String(count[w]).padStart(7)} ${w}\n`).join('')
  const both = (what, script, expect) => {
    const a = underLinux(['bash', '-c', script], { input }), b = underNautra(['bash', '-c', script], { input })
    if (expect) c.equal(`${what}: 期待した出力と終了コード`, [a.text, a.code], expect)
    c.equal(`${what}: 出力・終了コードが実機と一致`, [b.text, b.err, b.code], [a.text, a.err, a.code])
  }
  both('sort | uniq -c', 'LC_ALL=C sort | uniq -c', [want, 0])
  both('多い順に並べる', 'LC_ALL=C sort | uniq -c | LC_ALL=C sort -k1,1nr -k2 | tee /dev/stderr | wc -l')
  both('パイプの途中の失敗', 'set -o pipefail; sort | uniq -c | grep nothing', ['', 1])
  both('子プロセスの終了コード', 'sort | uniq -d | (while read w; do echo "[$w]"; done; exit 7)', [Object.keys(count).filter(w => count[w] > 1).sort().map(w => `[${w}]\n`).join(''), 7])
  both('シグナルで終わる子', 'sleep 30 & kill -TERM $!; wait $!; echo "status $?"', ['status 143\n', 0])
}
