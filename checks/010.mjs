import { item } from '../lib/browser.mjs'
export default async c => {
  const { r } = await item(c, 10); c.env.gpu = r.gpu
  c.equal('100 フレーム描いた', r.frames, 100)
  c.equal('描画中の読み戻しは 0 回', r.readbacks_during_frames, 0)
  c.equal('最後に数えた粒子数が一致', r.alive, r.particles)
  c.ok('粒子が計算どおりの位置にある', r.drift < 1e-3, r.drift)
  c.equal('GPU のエラーなし', r.errors, [])
  c.measure('1 フレーム', `${r.frame_ms.toFixed(2)} ms`)
}
