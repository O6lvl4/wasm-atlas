import { readFileSync } from 'node:fs'
import { board, flash, real, standIn } from '../firmware/board.mjs'
import { at } from '../lib/tools.mjs'
export default async c => {
  if (real) return c.block('実機の温度計に決まった模擬入力を与える手段')
  c.substitute(standIn)
  const b = await board(c), ask = async l => (await b.con.ask(l)).at(-1)
  b.celsius(25)
  const fw = await ask('crc')
  await flash(b.con, 'a', readFileSync(at('build/mcu_temp.wasm')))
  await flash(b.con, 'b', readFileSync(at('build/mcu_temp_v2.wasm')))
  const got = []
  for (const s of ['a', 'b', 'a']) {
    c.equal(`領域 ${s} を選ぶ`, await ask(`use ${s}`), 'ok')
    got.push([await ask('call slot version'), await ask('call slot corrected 0'), (await b.con.ask('call slot show 0'))[0]])
  }
  // By hand: v1 = 25000 - 400; v2 = 25000 - 400 - (25000 - 20000) * 2 / 100.
  c.equal('旧版 → 24.6℃', got[0], ['= 1', '= 24600', '24.6 C'])
  c.equal('新版 → 24.5℃（傾きの補正が加わる）', got[1], ['= 2', '= 24500', '24.5 C'])
  c.equal('旧版に戻すと最初の値と一致', got[2], got[0])
  // The choice and the modules are in flash, not in RAM.
  await ask('use b')
  const boot = await b.reset()
  c.ok('リセットしても選んだ領域が残る', boot.some(l => /slot b$/.test(l)), boot)
  b.celsius(25) // the emulated thermometer goes back to 0 degrees with the reset
  await new Promise(r => setTimeout(r, 300))
  c.equal('リセット後も新版で動く', await ask('call slot corrected 0'), '= 24500')
  await ask('use a')
  c.equal('本体のファームウェアは変わっていない（CRC-32）', await ask('crc'), fw)
  await ask('erase b')
  c.equal('消した領域は動かず、エラーになる', await ask('call b corrected 0'), 'error: no such module')
  c.equal('その間も旧版は動く', await ask('call slot corrected 0'), '= 24600')
  c.measure('動かした場所', 'Renode 1.17.1 の nucleo_h753zi（実機は使っていない）')
  c.measure('保存領域', '内蔵フラッシュのバンク 2 に 128 KiB × 2（Renode の STM32H7 フラッシュコントローラー）')
  c.measure('モジュールの大きさ（旧版 / 新版）', ['mcu_temp', 'mcu_temp_v2'].map(n => `${readFileSync(at(`build/${n}.wasm`)).length} B`).join(' / '))
}
