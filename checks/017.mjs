import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 17, { args: ['--enable-features=WebMachineLearningNeuralNetwork'] })
  c.equal('CPU（Wasm）版が10枚を正しく分類', r.cpu_right, 10)
  const npu = r.devices.find(d => d.asked === 'npu')
  c.ok('NPU を指定した結果が記録されている', npu.ran || npu.refused, npu)
  const ran = r.devices.filter(d => d.ran)
  c.ok('WebNN で動いた経路があり、出力を CPU 版と比べられる', ran.length > 0 && ran.every(d => d.same_answers && d.max_score_difference < 0.5), ran)
  for (const d of r.devices) c.measure(`deviceType=${d.asked}`, d.ran ? `実行できた。スコアの差の最大 ${d.max_score_difference.toPrecision(2)}、初回 ${d.first_ms.toFixed(1)} ms、以後 ${d.later_ms.toFixed(1)} ms` : `動かず: ${d.refused}`)
  c.measure('未確認の範囲', 'WebNN は希望する装置を伝えるだけで、演算が実際に Neural Engine で走ったかは API から分からない')
}
