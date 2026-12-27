import { board, standIn } from '../firmware/board.mjs'
export default async c => {
  const b = await board(c)
  if (!b.real) c.substitute(standIn)
  const want = kib => { let s = 0; for (let i = 0; i < kib * 1024; i++) s += i % 251; return `= ${s}` }
  const up = async () => Number((await b.con.ask('up'))[0].match(/\d+/)[0])
  const mem = async () => (await b.con.ask('mem'))[0].match(/pool (\d+) free (\d+) peak (\d+)/).slice(1).map(Number)
  const t0 = await up(), [size, free0] = await mem()
  c.equal('小さなモジュールは動く（加算）', await b.con.ask('call add add 19 23'), ['= 42'])
  c.equal('小さな作業領域も使える（1 KiB を書いて合計）', await b.con.ask('call fill fill 1'), [want(1)])
  const over = await b.con.ask('call big size')
  c.ok('最初から 512 KiB（8 ページ）を求める Almide のモジュールは、読み込みの時点でエラー', over.length === 1 && /^error: .*allocate linear memory failed/.test(over[0]), over)
  // The largest single buffer that still works.
  let lo = 1, hi = 256
  const seen = []
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1, r = await b.con.ask(`call fill fill ${mid}`, 120000)
    seen.push([mid, r.at(-1)])
    if (r.at(-1) === want(mid)) lo = mid; else hi = mid
  }
  const bad = await b.con.ask(`call fill fill ${hi}`)
  c.ok('実行中に上限を超えるとエラーを返す', bad.some(l => l.startsWith('error:')), bad)
  c.ok('エラーになった大きさはすべて error で返り、誤った答えはない', seen.every(([k, r]) => r === want(k) || r.startsWith('error:')), seen)
  c.equal('エラーのあとも小さなモジュールは動く', await b.con.ask('call add add 19 23'), ['= 42'])
  const [, free1, peak] = await mem(), t1 = await up()
  c.ok('基板は再起動していない（起動からの時間が続いている、起動の表示なし）', t1 > t0 && !b.con.text.includes('Booting'), { t0, t1 })
  c.equal('失敗したモジュールのメモリは残っていない', free1, free0)
  c.measure('プール（固定）', `${size.toLocaleString()} B（AXI SRAM 512 KiB）`)
  c.measure('Almide のモジュールが 1 度に確保できた最大', `${lo} KiB（${hi} KiB でエラー）`)
  c.measure('プールの最大使用量', `${peak.toLocaleString()} B`)
}
