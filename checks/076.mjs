import { statSync } from 'node:fs'
import { board, standIn } from '../firmware/board.mjs'
import { at } from '../lib/tools.mjs'
export default async c => {
  const b = await board(c)
  if (!b.real) c.substitute(standIn)
  c.ok('起動時に 19 + 23 = 42 と表示', b.boot.includes('19 + 23 = 42'), b.boot)
  for (let i = 1; i <= 3; i++) {
    const again = await b.reset()
    c.ok(`リセット ${i} 回目: 起動し直して 42 と表示`, again.some(l => l.startsWith('*** Booting Zephyr')) && again.includes('19 + 23 = 42'), again)
  }
  c.equal('加算は Wasm の関数が計算している（別の入力）', await b.con.ask('call add add 20 -61'), ['= -41'])
  const [, size, free, peak] = (await b.con.ask('mem'))[0].match(/pool (\d+) free (\d+) peak (\d+)/).map(Number)
  c.measure('加算モジュール（Almide）', `${statSync(at('build/mcu_add.wasm')).size} B`)
  c.measure('加算 1 回に要るメモリ（線形メモリ 7 ページ = 458,752 B を含む）', `${peak.toLocaleString()} B / プール ${size.toLocaleString()} B`)
  c.measure('ファームウェア（Zephyr + WAMR + モジュール 5 つ）', `${statSync(at('build/firmware/zephyr/zephyr.bin')).size.toLocaleString()} B`)
  c.ok('実行後にメモリが戻る', size - free < 1024, { size, free })
}
