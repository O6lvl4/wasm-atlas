import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 20, { args: ['--enable-features=WebMachineLearningNeuralNetwork'] })
  c.equal('この環境では3経路とも使える', r.seen, { WebNN: '', WebGPU: '', CPU: '' })
  c.equal('無効にした経路ごとの選択', r.runs.map(x => [x.off.join('+'), x.route]), [['', 'WebNN'], ['WebNN', 'WebGPU'], ['WebGPU', 'WebNN'], ['CPU', 'WebNN'], ['WebNN+WebGPU', 'CPU'], ['WebNN+WebGPU+CPU', '']])
  c.ok('理由と推論結果が画面に出ている', r.runs.every(x => r.shown.includes(x.reason) && r.shown.includes(x.guesses.join(' '))))
  c.ok('どの経路でも10枚を正しく分類', r.runs.slice(0, 5).every(x => x.guesses.join() === '0,1,2,3,4,5,6,7,8,9'), r.runs.map(x => x.guesses.join('')))
}
