import { board, real, standIn } from '../firmware/board.mjs'
export default async c => {
  if (real) return c.block('実機の温度計に決まった 25.0℃ を入力する手段（この検査は模擬入力を使う）')
  const b = await board(c)
  c.substitute(standIn)
  const show = async (t, sensor) => { b.celsius(t); await new Promise(r => setTimeout(r, 300)); return (await b.con.ask(`call temp show ${sensor}`))[0] }
  // The condition itself: simulated input 25.0, correction -0.4 (sensor 0), shown as 24.6.
  c.equal('模擬入力 25.0℃、補正 −0.4℃ → 24.6℃ と表示', await show(25, 0), '24.6 C')
  c.equal('0.0℃ → −0.4℃', await show(0, 0), '-0.4 C')
  c.equal('−10.5℃ → −10.9℃', await show(-10.5, 0), '-10.9 C')
  c.equal('別のセンサー（補正 +0.25℃）は 20.0℃ → 20.3℃', await show(20, 1), '20.3 C')
  c.equal('補正のないセンサーは 25.0℃ のまま', await show(25, 2), '25.0 C')
  c.measure('動かした場所', 'Renode 1.17.1 の nucleo_h753zi（実機は使っていない）')
  c.measure('入力の経路', 'Renode の TMP108（I2C1、0x48）→ Zephyr の tmp108 ドライバー → ホスト関数 read_temp → Almide の corrected')
}
