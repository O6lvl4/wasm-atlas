// atlas run [ids...|a-b|all]   run checks, write evidence/NNN.json
// atlas report                 RESULTS.md and the progress file the Atlas page imports
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { Check } from '../lib/check.mjs'
const root = new URL('..', import.meta.url)
const items = JSON.parse(readFileSync(new URL('atlas/items.json', root), 'utf8'))
const byId = new Map(items.map(i => [i.id, i]))
const pad = n => String(n).padStart(3, '0')
const file = (dir, id, ext) => new URL(`${dir}/${pad(id)}.${ext}`, root)

function ids(args) {
  if (!args.length || args[0] === 'all') return items.map(i => i.id).filter(i => existsSync(file('checks', i, 'mjs')))
  return args.flatMap(a => {
    const [x, y] = a.split('-').map(Number)
    return y ? Array.from({ length: y - x + 1 }, (_, k) => x + k) : [x]
  })
}

async function run(args) {
  let bad = 0
  for (const id of ids(args)) {
    const src = file('checks', id, 'mjs')
    if (!existsSync(src)) { console.log(`${pad(id)} no check written`); bad++; continue }
    const mod = await import(src)
    const c = new Check(byId.get(id))
    const t0 = Date.now()
    try { await mod.default(c) } catch (e) { c.error = String(e?.stack ?? e) }
    for (const f of c.cleanups.reverse()) { try { await f() } catch {} }
    const r = c.result(Date.now() - t0)
    writeFileSync(file('evidence', id, 'json'), JSON.stringify(r, null, 2) + '\n')
    console.log(`${pad(id)} ${r.status.padEnd(7)} ${r.name}  ${r.checks.filter(x => x.ok).length}/${r.checks.length}` +
      (r.substitutes.length ? `  [${r.substitutes.join(' / ')}]` : '') + (r.blocked ? `  [needs: ${r.blocked}]` : ''))
    for (const x of r.checks) if (!x.ok) console.log(`      ✗ ${x.what}  ${JSON.stringify(x.detail ?? '')}`)
    if (r.error) console.log('      ' + r.error.split('\n').slice(0, 6).join('\n      '))
    if (r.status === 'failed') bad++
  }
  process.exit(bad ? 1 : 0)
}

function report() {
  const res = new Map(readdirSync(new URL('evidence/', root)).filter(f => /^\d{3}\.json$/.test(f))
    .map(f => JSON.parse(readFileSync(new URL('evidence/' + f, root), 'utf8'))).map(r => [r.id, r]))
  const label = { met: '達成', partial: '一部', blocked: '未実施', failed: '失敗' }
  const share = JSON.parse(readFileSync(new URL('atlas/almide.json', root), 'utf8')), count = {}
  const rows = items.map(i => {
    const r = res.get(i.id), s = r?.status ?? 'none'
    count[s] = (count[s] ?? 0) + 1
    const note = !r ? '' : r.status === 'met' ? r.measures.slice(0, 3).map(m => `${m.what}: ${m.value}`).join('、')
      : r.status === 'failed' ? r.checks.filter(c => !c.ok).map(c => c.what).join('、') || 'エラー' : [...r.substitutes, r.blocked].filter(Boolean).join('。')
    return `| ${i.id} | ${i.name} | ${label[s] ?? '未着手'} | ${i.done} | ${note.replaceAll('|', '\\|')} | ${share[i.id]?.[0] || (share[i.id] ? 'なし' : '')} | ${share[i.id]?.[1] ?? ''} |`
  })
  const head = `達成 ${count.met ?? 0} ／ 一部 ${count.partial ?? 0} ／ 未実施 ${count.blocked ?? 0} ／ 失敗 ${count.failed ?? 0} ／ 未着手 ${count.none ?? 0}（全 ${items.length} 件）`
  writeFileSync(new URL('RESULTS.md', root), `# 検査の結果

${head}

- 達成: 達成条件を、書いてあるとおりの環境で検査して通った
- 一部: 実装は動いたが、条件にある実機やクラウドの代わりにシミュレーターや模擬サーバーで検査した
- 未実施: 手元にない機器やアカウントが要る

\`evidence/\` に検査ごとの記録がある。このファイルは \`npm run report\` が書く。

| # | 項目 | 結果 | 達成条件 | 計測値・残っていること | Almide で書いた部分 | ほかの部分 |
|---|---|---|---|---|---|---|
${rows.join('\n')}
`)
  const done = items.filter(i => res.get(i.id)?.status === 'met').map(i => i.id)
  writeFileSync(new URL('Wasm-Cloud-Progress.json', root), JSON.stringify({ version: 4, done, extra: [] }, null, 2) + '\n')
  console.log(head)
}

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'run') await run(rest)
else if (cmd === 'report') report()
else { console.error('usage: atlas run [ids|a-b|all] | report'); process.exit(2) }
