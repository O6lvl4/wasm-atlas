import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 22)
  for (const x of r.runs) {
    c.ok(`${x.rate} Hz で最大成分が 1 kHz のビンかその隣`, Math.abs(x.bin - Math.round(x.exact)) <= 1, x)
    c.ok(`${x.rate} Hz で定義どおりの DFT と一致`, x.dft_difference < 1e-2, x.dft_difference); c.ok('Canvas の棒もそこにある', x.drawn)
    c.measure(`${x.rate} Hz`, `ビン ${x.bin}（計算上 ${x.exact.toFixed(2)}）、${x.ms.toFixed(2)} ms`)
  }
}
